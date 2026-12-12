import { UpdateUserDto } from './dto/update-user.dto';
import {
	Injectable,
	NotFoundException,
	ConflictException,
	ForbiddenException,
	BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma, Role, ReportStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ChangeRoleDto } from './dto/chnage-role.dto';
import { UserFiltersDto } from './dto/user-filters.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UpdateAvatarDto } from './dto/update-avatar-dto';
import { TechnicianFiltersDto } from './dto/technician-filters.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { ActiveUser } from '@/interface/active-user.interface';
import { randomBytes } from 'crypto';
import {
	downgradeHeadIfNoRemainingDepartments,
	getHeadedDepartmentIds,
	resolveHeadScopedDepartmentIds,
} from '@/common/utils/department-scope.util';

@Injectable()
export class UsersService {
	constructor(private prisma: PrismaService) {}

	async create(dto: CreateUserDto, requester: ActiveUser) {
		if (requester.role === Role.DEPARTMENT_HEAD) {
			const headedIds = await getHeadedDepartmentIds(
				this.prisma,
				requester.id,
			);
			if (headedIds.length === 0) {
				throw new ForbiddenException(
					'No tiene un departamento asignado para crear usuarios.',
				);
			}
			if (!dto.departmentId || !headedIds.includes(dto.departmentId)) {
				throw new ForbiddenException(
					'Solo puede crear usuarios dentro de los departamentos que coordina.',
				);
			}
		}

		if (
			dto.role === Role.TECHNICIAN &&
			(!dto.specialties || dto.specialties.length === 0)
		) {
			throw new BadRequestException(
				'Debe proporcionar al menos una especialidad al crear un TÉCNICO',
			);
		}

		if (dto.role === Role.DEPARTMENT_HEAD && !dto.departmentId) {
			throw new BadRequestException(
				'El departamento es obligatorio al crear un Jefe de Departamento',
			);
		}

		if (dto.departmentId) {
			const department = await this.prisma.department.findUnique({
				where: { id: dto.departmentId },
			});
			if (!department) {
				throw new NotFoundException(
					'El departamento especificado no existe',
				);
			}
		}

		const generatedPassword = randomBytes(12).toString('base64url');
		const hashedPassword = await bcrypt.hash(generatedPassword, 10);

		try {
			return await this.prisma.$transaction(async (tx) => {
				const user = await tx.user.create({
					data: {
						name: dto.name,
						email: dto.email,
						password: hashedPassword,
						role: dto.role,
						departmentId: dto.departmentId ?? null,
						specialties:
							dto.role === Role.TECHNICIAN
								? (dto.specialties ?? [])
								: [],
					},
					select: {
						id: true,
					},
				});

				if (dto.role === Role.DEPARTMENT_HEAD && dto.departmentId) {
					const targetDept = await tx.department.findUnique({
						where: { id: dto.departmentId },
					});

					if (
						targetDept?.headUserId &&
						targetDept.headUserId !== user.id
					) {
						await downgradeHeadIfNoRemainingDepartments(
							tx,
							targetDept.headUserId,
							dto.departmentId,
						);
					}

					await tx.department.update({
						where: { id: dto.departmentId },
						data: { headUserId: user.id },
					});
				}

				return { success: true, id: user.id };
			});
		} catch (error) {
			if (
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === 'P2002'
			) {
				throw new ConflictException(
					'El correo ya está en uso por otro usuario',
				);
			}
			throw error;
		}
	}

	async getStats(user: ActiveUser, departmentId?: string) {
		let where: Prisma.UserWhereInput = {};

		if (user.role === Role.DEPARTMENT_HEAD) {
			const headedIds = await resolveHeadScopedDepartmentIds(
				this.prisma,
				user.id,
				departmentId,
			);
			where = { departmentId: { in: headedIds } };
		} else if (departmentId) {
			where = { departmentId };
		}

		const [
			total,
			departmentHeads,
			technicians,
			members,
			actives,
			inactives,
		] = await Promise.all([
			this.prisma.user.count({ where }),
			this.prisma.user.count({
				where: { ...where, role: Role.DEPARTMENT_HEAD },
			}),
			this.prisma.user.count({
				where: { ...where, role: Role.TECHNICIAN },
			}),
			this.prisma.user.count({ where: { ...where, role: Role.MEMBER } }),
			this.prisma.user.count({ where: { ...where, isActive: true } }),
			this.prisma.user.count({ where: { ...where, isActive: false } }),
		]);

		return {
			total,
			departmentHeads: departmentHeads,
			technicians,
			members,
			actives,
			inactives,
		};
	}

	async findAll(user: ActiveUser, filters: UserFiltersDto) {
		let scopedDepartmentIds: string[] | undefined;

		if (user.role === Role.DEPARTMENT_HEAD) {
			scopedDepartmentIds = await resolveHeadScopedDepartmentIds(
				this.prisma,
				user.id,
				filters.departmentId,
			);
		} else if (user.role !== Role.MANAGER) {
			throw new ForbiddenException(
				'No tiene permisos para listar usuarios.',
			);
		}

		const {
			page = 1,
			limit = 10,
			search,
			role,
			departmentId,
			isActive,
			specialty,
		} = filters;
		const skip = (page - 1) * limit;

		const where: any = {};

		if (search) {
			where.OR = [
				{ name: { contains: search, mode: 'insensitive' } },
				{ email: { contains: search, mode: 'insensitive' } },
			];
		}

		if (role) {
			if (Array.isArray(role)) {
				where.role = { in: role };
			} else {
				where.role = role;
			}
		}
		if (scopedDepartmentIds !== undefined) {
			where.departmentId = { in: scopedDepartmentIds };
		} else if (departmentId) {
			where.departmentId = departmentId;
		}
		if (isActive !== undefined) where.isActive = isActive;
		if (specialty) where.specialties = { has: specialty };

		const [data, total] = await this.prisma.$transaction([
			this.prisma.user.findMany({
				where,
				skip,
				take: limit,
				select: {
					id: true,
					name: true,
					email: true,
					role: true,
					isActive: true,
					avatar: true,
					specialties: true,
					department: {
						select: { id: true, name: true },
					},
					headedDepartments: {
						select: { id: true, name: true },
						orderBy: { name: 'asc' },
					},
				},
				orderBy: { name: 'asc' },
			}),
			this.prisma.user.count({ where }),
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

	async findOne(id: string, requester?: ActiveUser) {
		const user = await this.prisma.user.findUnique({
			where: { id },
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				isActive: true,
				avatar: true,
				departmentId: true,
				specialties: true,
				department: {
					select: { id: true, name: true },
				},
				headedDepartments: {
					select: { id: true, name: true },
					orderBy: { name: 'asc' },
				},
				createdAt: true,
			},
		});

		if (!user)
			throw new NotFoundException(`Usuario con ID ${id} no encontrado`);

		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can view any profile
			} else if (requester.id === user.id) {
				// Anyone can view their own profile
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				await this.ensureHeadCanManageDepartment(
					requester.id,
					user.departmentId,
					'No tiene permisos para ver este perfil.',
				);
			} else {
				// Members/Technicians cannot view other profiles
				throw new ForbiddenException(
					'No tiene permisos para ver este perfil.',
				);
			}
		}

		return user;
	}

	async updateProfile(userId: string, dto: UpdateMyProfileDto) {
		await this.ensureUserExists(userId);

		if (dto.password) {
			dto.password = await bcrypt.hash(dto.password, 10);
		}

		try {
			return await this.prisma.user.update({
				where: { id: userId },
				data: dto,
				select: {
					id: true,
					name: true,
					email: true,
					role: true,
					isActive: true,
					avatar: true,
					departmentId: true,
					specialties: true,
					department: {
						select: { id: true, name: true },
					},
					headedDepartments: {
						select: { id: true, name: true },
						orderBy: { name: 'asc' },
					},
					createdAt: true,
				},
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'Este correo ya está en uso por otra cuenta',
					);
				}
			}
			throw error;
		}
	}

	async updateAvatar(userId: string, dto: UpdateAvatarDto) {
		await this.ensureUserExists(userId);

		// ponytail: storing the avatar configuration directly as a JSON value
		return await this.prisma.user.update({
			where: { id: userId },
			data: { avatar: dto as any },
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				isActive: true,
				avatar: true,
				departmentId: true,
				specialties: true,
				department: {
					select: { id: true, name: true },
				},
				headedDepartments: {
					select: { id: true, name: true },
					orderBy: { name: 'asc' },
				},
				createdAt: true,
			},
		});
	}

	async update(
		id: string,
		updateData: UpdateUserDto,
		requester?: ActiveUser,
	) {
		const user = await this.ensureUserExists(id);

		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can edit any user
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				await this.ensureHeadCanManageDepartment(
					requester.id,
					user.departmentId,
					'No tiene permisos para editar este usuario.',
				);
			} else {
				throw new ForbiddenException(
					'No tiene permisos para editar este usuario.',
				);
			}
		}

		if (updateData.password) {
			updateData.password = await bcrypt.hash(updateData.password, 10);
		}

		try {
			await this.prisma.user.update({
				where: { id },
				data: updateData,
			});
			return { success: true };
		} catch (error: any) {
			if (error.code === 'P2002') {
				throw new ConflictException(
					'El correo ya está en uso por otro usuario',
				);
			}
			throw error;
		}
	}

	async changeRole(id: string, dto: ChangeRoleDto) {
		const user = await this.prisma.user.findUnique({
			where: { id },
			include: { headedDepartments: { select: { id: true } } },
		});

		if (!user) {
			throw new NotFoundException('El usuario especificado no existe');
		}

		const newRole = dto.role;
		const oldRole = user.role;

		if (newRole === Role.TECHNICIAN) {
			if (!dto.specialties || dto.specialties.length === 0) {
				throw new BadRequestException(
					'Debe proporcionar al menos una especialidad al cambiar al rol de TÉCNICO',
				);
			}
		}

		if (newRole === Role.DEPARTMENT_HEAD) {
			if (!user.departmentId) {
				throw new BadRequestException(
					'El usuario debe pertenecer a un departamento para ser Jefe de Departamento',
				);
			}
		}

		return await this.prisma.$transaction(async (tx) => {
			// 1. Handle leaving previous role
			if (
				oldRole === Role.DEPARTMENT_HEAD &&
				newRole !== Role.DEPARTMENT_HEAD
			) {
				if ((user.headedDepartments?.length ?? 0) > 0) {
					await tx.department.updateMany({
						where: { headUserId: id },
						data: { headUserId: null },
					});
				}
			}

			if (oldRole === Role.TECHNICIAN && newRole !== Role.TECHNICIAN) {
				// Clear specialty & unassign active reports
				const activeReports = await tx.report.findMany({
					where: {
						assignedToId: id,
						status: {
							in: [
								ReportStatus.ASSIGNED,
								ReportStatus.IN_PROGRESS,
							],
						},
					},
					select: { id: true },
				});

				if (activeReports.length > 0) {
					await tx.report.updateMany({
						where: { id: { in: activeReports.map((r) => r.id) } },
						data: {
							assignedToId: null,
							status: ReportStatus.APPROVED,
						},
					});
				}

				await tx.report.updateMany({
					where: { assignedToId: id },
					data: { assignedToId: null },
				});
			}

			// 2. Handle entering new role
			if (newRole === Role.DEPARTMENT_HEAD && user.departmentId) {
				const currentDept = await tx.department.findUnique({
					where: { id: user.departmentId },
				});

				if (currentDept?.headUserId && currentDept.headUserId !== id) {
					await downgradeHeadIfNoRemainingDepartments(
						tx,
						currentDept.headUserId,
						user.departmentId,
					);
				}

				await tx.department.update({
					where: { id: user.departmentId },
					data: { headUserId: id },
				});
			}

			const updatedSpecialties =
				newRole === Role.TECHNICIAN ? (dto.specialties ?? []) : [];

			// 3. Update user role and specialty
			return await tx.user.update({
				where: { id },
				data: {
					role: newRole,
					specialties: updatedSpecialties,
				},
				select: {
					id: true,
					name: true,
					email: true,
					role: true,
					departmentId: true,
					specialties: true,
				},
			});
		});
	}

	async assignDepartment(id: string, departmentId: string | null) {
		await this.ensureUserExists(id);

		if (departmentId) {
			const deptExists = await this.prisma.department.findUnique({
				where: { id: departmentId },
			});
			if (!deptExists) {
				throw new NotFoundException(
					'El departamento especificado no existe',
				);
			}
		}

		// Membership (`user.departmentId`) is decoupled from leadership (`Department.headUserId`).
		return await this.prisma.user.update({
			where: { id },
			data: { departmentId },
			include: {
				department: true,
				headedDepartments: {
					select: { id: true, name: true },
					orderBy: { name: 'asc' },
				},
			},
		});
	}

	async deactivate(id: string, requester: ActiveUser) {
		await this.ensureUserExists(id);

		const user = await this.prisma.user.findUnique({
			where: { id },
			select: { departmentId: true },
		});

		if (requester.role !== Role.MANAGER) {
			await this.ensureHeadCanManageDepartment(
				requester.id,
				user?.departmentId,
				'No tiene permisos para desactivar este usuario.',
			);
		}

		return await this.prisma.user.update({
			where: { id },
			data: { isActive: false },
			select: { id: true, name: true, isActive: true },
		});
	}

	async activate(id: string, requester: ActiveUser) {
		await this.ensureUserExists(id);

		const user = await this.prisma.user.findUnique({
			where: { id },
			select: { departmentId: true },
		});

		if (requester.role !== Role.MANAGER) {
			await this.ensureHeadCanManageDepartment(
				requester.id,
				user?.departmentId,
				'No tiene permisos para activar este usuario.',
			);
		}

		return await this.prisma.user.update({
			where: { id },
			data: { isActive: true },
			select: { id: true, name: true, isActive: true },
		});
	}

	async findTechnicians(filters: TechnicianFiltersDto) {
		const page = filters.page ?? 1;
		const limit = filters.limit ?? 10;
		const skip = (page - 1) * limit;

		const where = {
			isActive: true,
			role: Role.TECHNICIAN,

			...(filters.specialty && {
				specialties: { has: filters.specialty },
			}),

			...(filters.search && {
				name: {
					contains: filters.search,
				},
			}),
		};

		const [data, total] = await this.prisma.$transaction([
			this.prisma.user.findMany({
				where,
				skip,
				take: limit,
				select: {
					id: true,
					name: true,
					email: true,
					specialties: true,
					avatar: true,
				},
				orderBy: {
					name: 'asc',
				},
			}),

			this.prisma.user.count({
				where,
			}),
		]);

		return {
			data,
			meta: {
				total,
				page,
				limit,
				lastPage: Math.ceil(total / limit),
				specialty: filters.specialty ?? 'ALL',
			},
		};
	}
	private async ensureUserExists(id: string) {
		const user = await this.prisma.user.findUnique({ where: { id } });
		if (!user)
			throw new NotFoundException(`Usuario con ID ${id} no encontrado`);
		return user;
	}

	private async ensureHeadCanManageDepartment(
		headUserId: string,
		targetDepartmentId: string | null | undefined,
		forbiddenMessage: string,
	) {
		if (!targetDepartmentId) {
			throw new ForbiddenException(forbiddenMessage);
		}
		const headedIds = await getHeadedDepartmentIds(this.prisma, headUserId);
		if (!headedIds.includes(targetDepartmentId)) {
			throw new ForbiddenException(forbiddenMessage);
		}
	}
}
