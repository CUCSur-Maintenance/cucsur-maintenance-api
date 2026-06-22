import { UpdateUserDto } from './dto/update-user.dto';
import {
	Injectable,
	NotFoundException,
	ConflictException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma, Role } from '@prisma/client';
import {} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserFiltersDto } from './dto/user-filters.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { TechnicianFiltersDto } from './dto/technician-filters.dto';

@Injectable()
export class UsersService {
	constructor(private prisma: PrismaService) {}

	async findAll(filters: UserFiltersDto) {
		const {
			page = 1,
			limit = 10,
			search,
			role,
			departmentId,
			isActive,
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

	async findOne(id: string) {
		const user = await this.prisma.user.findUnique({
			where: { id },
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				isActive: true,
				avatarId: true,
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
					avatarId: true,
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

	async update(id: string, updateData: UpdateUserDto) {
		await this.ensureUserExists(id);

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

	async deactivate(id: string) {
		await this.ensureUserExists(id);

		return await this.prisma.user.update({
			where: { id },
			data: { isActive: false },
			select: { id: true, name: true, isActive: true },
		});
	}

	async activate(id: string) {
		await this.ensureUserExists(id);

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
					specialty: true,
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
