import {
	Injectable,
	ConflictException,
	NotFoundException,
	BadRequestException,
	ForbiddenException,
} from '@nestjs/common';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { Role, Prisma } from '@prisma/client';
import { DepartmentFiltersDto } from './dto/department-filters.dto';
import { ActiveUser } from '@/interface/active-user.interface';
import { ApiDepartment } from './entities/department.entity';

@Injectable()
export class DepartmentsService {
	constructor(private prisma: PrismaService) {}

	async getStats() {
		const [total, publicCount, privateCount, withoutHead] =
			await Promise.all([
				this.prisma.department.count(),
				this.prisma.department.count({ where: { isPublic: true } }),
				this.prisma.department.count({ where: { isPublic: false } }),
				this.prisma.department.count({ where: { headUserId: null } }),
			]);

		return {
			total,
			public: publicCount,
			private: privateCount,
			withoutHead,
		};
	}

	async create(dto: CreateDepartmentDto) {
		// Validar que si es restringido, tenga código de inscripción
		if (dto.isPublic === false && !dto.enrollmentCode) {
			throw new BadRequestException(
				'El código de inscripción es obligatorio para departamentos restringidos',
			);
		}

		if (dto.headUserId) {
			await this.validateAndPrepareHeadAssignment(dto.headUserId);
		}

		try {
			return await this.prisma.$transaction(async (tx) => {
				const dept = await tx.department.create({
					data: {
						name: dto.name,
						headUserId: dto.headUserId || null,
						isPublic: dto.isPublic ?? true,
						enrollmentCode: dto.enrollmentCode || null,
					},
				});

				if (dto.headUserId) {
					const user = await tx.user.findUnique({
						where: { id: dto.headUserId },
					});
					const newRole =
						user?.role === Role.MANAGER
							? Role.MANAGER
							: Role.DEPARTMENT_HEAD;

					await tx.user.update({
						where: { id: dto.headUserId },
						data: {
							role: newRole,
							departmentId: dept.id,
						},
					});
				}

				return await tx.department.findUnique({
					where: { id: dept.id },
					include: { head: true },
				});
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('El nombre o código ya existe');
				}
			}

			throw error;
		}
	}

	async findAll(filters: DepartmentFiltersDto) {
		const { page = 1, limit = 10, search, isPublic } = filters;
		const skip = (page - 1) * limit;

		const where: any = {};

		if (search) {
			where.OR = [
				{ name: { contains: search, mode: 'insensitive' } },
				{ head: { name: { contains: search, mode: 'insensitive' } } },
			];
		}

		if (isPublic !== undefined) where.isPublic = isPublic;

		const [data, total] = await this.prisma.$transaction([
			this.prisma.department.findMany({
				where,
				skip,
				take: limit,
				include: {
					head: {
						select: {
							id: true,
							name: true,
							email: true,
							avatar: true,
						},
					},
					_count: {
						select: { members: true, reports: true },
					},
				},
				orderBy: { name: 'asc' },
			}),
			this.prisma.department.count({ where }),
		]);

		return {
			data,
			meta: {
				total,
				page,
				lastPage: Math.ceil(total / limit),
				hasNextPage: page < Math.ceil(total / limit),
				hasPreviousPage: page > 1,
			},
		};
	}

	async findPublicDepartments() {
		return await this.prisma.department.findMany({
			select: {
				id: true,
				name: true,
			},
			where: { isPublic: true },
			orderBy: {
				name: 'asc',
			},
		});
	}

	async findOne(id: string, requester?: ActiveUser): Promise<ApiDepartment> {
		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can view any department
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				// Department head can only view their own department
				if (requester.departmentId !== id) {
					throw new ForbiddenException(
						'No tiene permisos para ver este departamento.',
					);
				}
			} else {
				throw new ForbiddenException(
					'No tiene permisos para ver este departamento.',
				);
			}
		}

		const department = await this.prisma.department.findUnique({
			where: { id },
			include: {
				head: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						avatar: true,
					},
				},
				_count: {
					select: { members: true, reports: true },
				},
			},
		});

		if (!department)
			throw new NotFoundException('Departamento no encontrado');

		return {
			id: department.id,
			name: department.name,
			isPublic: department.isPublic,
			enrollmentCode: department.enrollmentCode,
			bannerId: department.bannerId,
			createdAt: department.createdAt.toISOString(),
			requiresApproval: department.requiresApproval,
			head: department.head
				? {
						id: department.head.id,
						name: department.head.name,
						email: department.head.email,
						role: department.head.role,
						avatar: department.head.avatar,
					}
				: null,
			_count: department._count,
		};
	}

	async update(id: string, dto: UpdateDepartmentDto, requester?: ActiveUser) {
		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can edit any department
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				// Department head can only edit their own department
				if (requester.departmentId !== id) {
					throw new ForbiddenException(
						'No tiene permisos para editar este departamento.',
					);
				}
			} else {
				throw new ForbiddenException(
					'No tiene permisos para editar este departamento.',
				);
			}
		}

		const existing = await this.prisma.department.findUnique({
			where: { id },
		});
		if (!existing)
			throw new NotFoundException('Departamento no encontrado');

		const isPublic = dto.isPublic ?? existing.isPublic;
		const enrollmentCode = dto.enrollmentCode ?? existing.enrollmentCode;

		if (isPublic === false && !enrollmentCode) {
			throw new BadRequestException(
				'Debe proporcionar un código para convertir el departamento a restringido',
			);
		}

		let userToPromoteId: string | null = null;
		let oldHeadToDowngradeId: string | null = null;

		// Si headUserId es enviado en el DTO (incluso si es null)
		if (
			dto.headUserId !== undefined &&
			dto.headUserId !== existing.headUserId
		) {
			if (dto.headUserId) {
				await this.validateAndPrepareHeadAssignment(dto.headUserId, id);
				userToPromoteId = dto.headUserId;
			}

			if (existing.headUserId) {
				oldHeadToDowngradeId = existing.headUserId;
			}
		}

		try {
			return await this.prisma.$transaction(async (tx) => {
				if (oldHeadToDowngradeId) {
					await tx.user.update({
						where: { id: oldHeadToDowngradeId },
						data: { role: Role.MEMBER },
					});
				}

				if (userToPromoteId) {
					const user = await tx.user.findUnique({
						where: { id: userToPromoteId },
					});
					const newRole =
						user?.role === Role.MANAGER
							? Role.MANAGER
							: Role.DEPARTMENT_HEAD;

					await tx.user.update({
						where: { id: userToPromoteId },
						data: {
							role: newRole,
							departmentId: id,
						},
					});
				}

				await tx.department.update({
					where: { id },
					data: dto,
				});

				return { success: true };
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'El nombre o el código ya están en uso',
					);
				}
			}
			throw error;
		}
	}

	private async validateAndPrepareHeadAssignment(
		headUserId: string,
		currentDepartmentId?: string,
	) {
		const user = await this.prisma.user.findUnique({
			where: { id: headUserId },
		});
		if (!user) {
			throw new NotFoundException('El usuario asignado no existe');
		}

		if (user.role === Role.TECHNICIAN) {
			throw new BadRequestException(
				'El usuario asignado no puede ser un técnico',
			);
		}

		const existingDept = await this.prisma.department.findFirst({
			where: {
				headUserId,
				NOT: currentDepartmentId
					? { id: currentDepartmentId }
					: undefined,
			},
		});

		if (existingDept) {
			throw new ConflictException(
				'El usuario ya es jefe de otro departamento',
			);
		}

		return user;
	}

	async remove(id: string) {
		const dept = await this.prisma.department.findUnique({
			where: { id },
			include: { _count: { select: { reports: true } } },
		});

		if (!dept) throw new NotFoundException('Departamento no encontrado');

		// No borrar si hay historial para mantener integridad referencial
		if (dept._count.reports > 0) {
			throw new BadRequestException(
				'No se puede eliminar un departamento que tiene reportes asociados',
			);
		}

		return await this.prisma.department.delete({ where: { id } });
	}
}
