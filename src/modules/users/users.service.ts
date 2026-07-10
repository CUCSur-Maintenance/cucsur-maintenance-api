import { UpdateUserDto } from './dto/update-user.dto';
import {
	Injectable,
	NotFoundException,
	ConflictException,
	ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma, Role } from '@prisma/client';
import {} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserFiltersDto } from './dto/user-filters.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UpdateAvatarDto } from './dto/update-avatar-dto';
import { TechnicianFiltersDto } from './dto/technician-filters.dto';
import { ActiveUser } from '@/interface/active-user.interface';

@Injectable()
export class UsersService {
	constructor(private prisma: PrismaService) {}

	async getStats() {
		const [
			total,
			departmentHeads,
			technicians,
			members,
			actives,
			inactives,
		] = await Promise.all([
			this.prisma.user.count(),
			this.prisma.user.count({ where: { role: Role.DEPARTMENT_HEAD } }),
			this.prisma.user.count({ where: { role: Role.TECHNICIAN } }),
			this.prisma.user.count({ where: { role: Role.MEMBER } }),
			this.prisma.user.count({ where: { isActive: true } }),
			this.prisma.user.count({ where: { isActive: false } }),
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
		if (user.role === Role.DEPARTMENT_HEAD) {
			filters.departmentId = user.departmentId || 'non-existent-id';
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
		if (departmentId) where.departmentId = departmentId;
		if (isActive !== undefined) where.isActive = isActive;
		if (specialty) where.specialty = specialty;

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
					specialty: true,
					department: {
						select: { id: true, name: true },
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
				specialty: true,
				department: {
					select: { id: true, name: true },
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
				// Department head can only view users in their own department
				if (
					!requester.departmentId ||
					user.departmentId !== requester.departmentId
				) {
					throw new ForbiddenException(
						'No tiene permisos para ver este perfil.',
					);
				}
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
					avatar: true,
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
				avatar: true,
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
				// Department head can only edit users in their own department
				if (
					!requester.departmentId ||
					user.departmentId !== requester.departmentId
				) {
					throw new ForbiddenException(
						'No tiene permisos para editar este usuario.',
					);
				}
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
			return await this.prisma.user.update({
				where: { id },
				data: updateData,
				select: {
					id: true,
					name: true,
					email: true,
					role: true,
					isActive: true,
				},
			});
		} catch (error: any) {
			if (error.code === 'P2002') {
				throw new ConflictException(
					'El correo ya está en uso por otro usuario',
				);
			}
			throw error;
		}
	}

	async changeRole(id: string, role: Role) {
		await this.ensureUserExists(id);

		return await this.prisma.user.update({
			where: { id },
			data: { role },
			select: { id: true, name: true, role: true },
		});
	}

	async assignDepartment(id: string, departmentId: string | null) {
		await this.ensureUserExists(id);

		if (departmentId) {
			const deptExists = await this.prisma.department.findUnique({
				where: { id: departmentId },
			});
			if (!deptExists)
				throw new NotFoundException(
					'El departamento especificado no existe',
				);
		}

		return await this.prisma.user.update({
			where: { id },
			data: { departmentId },
			include: { department: true },
		});
	}

	async deactivate(id: string, requester: ActiveUser) {
		await this.ensureUserExists(id);

		const user = await this.prisma.user.findUnique({
			where: { id },
			select: { departmentId: true },
		});

		if (
			requester.role !== Role.MANAGER &&
			(!requester.departmentId ||
				user?.departmentId !== requester.departmentId)
		) {
			throw new ForbiddenException(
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

		if (
			requester.role !== Role.MANAGER &&
			(!requester.departmentId ||
				user?.departmentId !== requester.departmentId)
		) {
			throw new ForbiddenException(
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
				specialty: filters.specialty,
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
					specialty: true,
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
}
