import {
	Injectable,
	ConflictException,
	NotFoundException,
	BadRequestException,
} from '@nestjs/common';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { Role, Prisma } from '@prisma/client';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { DepartmentFiltersDto } from './dto/department-filters.dto';

@Injectable()
export class DepartmentsService {
	constructor(private prisma: PrismaService) {}

	async create(dto: CreateDepartmentDto) {
		// Validar que si es restringido, tenga código de inscripción
		if (dto.isPublic === false && !dto.enrollmentCode) {
			throw new BadRequestException(
				'El código de inscripción es obligatorio para departamentos restringidos',
			);
		}

		let userToPromote: any = null;

		// Validar jefe de departamento si se proporciona
		if (dto.headUserId) {
			const user = await this.validateAndPrepareHeadAssignment(dto.headUserId);
			if (user.role === Role.MEMBER) {
				userToPromote = user;
			}
		}

		try {
			return await this.prisma.$transaction(async (tx) => {
				if (userToPromote) {
					await tx.user.update({
						where: { id: userToPromote.id },
						data: { role: Role.DEPARTMENT_HEAD },
					});
				}

				return await tx.department.create({
					data: {
						name: dto.name,
						headUserId: dto.headUserId || null,
						isPublic: dto.isPublic ?? true,
						enrollmentCode: dto.enrollmentCode || null,
					},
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
						select: { id: true, name: true, email: true },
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

	async findOne(id: string) {
		const department = await this.prisma.department.findUnique({
			where: { id },
			include: {
				head: {
					select: { id: true, name: true, email: true, role: true },
				},
				members: {
					take: 3,
					select: {
						id: true,
						name: true,
						role: true,
						isActive: true,
					},
				},
				_count: {
					select: { members: true, reports: true },
				},
			},
		});

		if (!department)
			throw new NotFoundException('Departamento no encontrado');
		return department;
	}

	/**
	 * Endpoint dedicado para listar los miembros de un departamento con paginación
	 */
	async findMembers(departmentId: string, pagination: PaginationDto) {
		const { page = 1, limit = 10 } = pagination;
		const skip = (page - 1) * limit;

		const departmentExists = await this.prisma.department.findUnique({
			where: { id: departmentId },
			select: { id: true },
		});

		if (!departmentExists) {
			throw new NotFoundException('Departamento no encontrado');
		}

		const [data, total] = await this.prisma.$transaction([
			this.prisma.user.findMany({
				where: { departmentId },
				skip,
				take: limit,
				select: {
					id: true,
					name: true,
					email: true,
					role: true,
					isActive: true,
				},
				orderBy: { name: 'asc' },
			}),
			this.prisma.user.count({
				where: { departmentId },
			}),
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

	async update(id: string, dto: UpdateDepartmentDto) {
		const existing = await this.prisma.department.findUnique({
			where: { id },
		});
		if (!existing)
			throw new NotFoundException('Departamento no encontrado');

		// Validar consistencia de código si se cambia a restringido
		const isPublic = dto.isPublic ?? existing.isPublic;
		const enrollmentCode = dto.enrollmentCode ?? existing.enrollmentCode;

		if (isPublic === false && !enrollmentCode) {
			throw new BadRequestException(
				'Debe proporcionar un código para convertir el departamento a restringido',
			);
		}

		let userToPromote: any = null;
		let oldHeadToDowngradeId: string | null = null;

		// Si headUserId es enviado en el DTO (incluso si es null)
		if (dto.headUserId !== undefined && dto.headUserId !== existing.headUserId) {
			if (dto.headUserId) {
				const user = await this.validateAndPrepareHeadAssignment(dto.headUserId, id);
				if (user.role === Role.MEMBER) {
					userToPromote = user;
				}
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

				if (userToPromote) {
					await tx.user.update({
						where: { id: userToPromote.id },
						data: { role: Role.DEPARTMENT_HEAD },
					});
				}

				return await tx.department.update({
					where: { id },
					data: dto,
					include: { head: true },
				});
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

	private async validateAndPrepareHeadAssignment(headUserId: string, currentDepartmentId?: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: headUserId },
		});
		if (!user) {
			throw new NotFoundException('El usuario asignado no existe');
		}

		if (user.role === Role.TECHNICIAN) {
			throw new BadRequestException('El usuario asignado no puede ser un técnico');
		}

		const existingDept = await this.prisma.department.findFirst({
			where: {
				headUserId,
				NOT: currentDepartmentId ? { id: currentDepartmentId } : undefined,
			},
		});

		if (existingDept) {
			throw new ConflictException('El usuario ya es jefe de otro departamento');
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
