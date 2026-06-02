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

		// Validar jefe de departamento si se proporciona
		if (dto.headUserId) {
			await this.validateHeadUser(dto.headUserId);
		}

		try {
			return await this.prisma.department.create({
				data: {
					name: dto.name,
					headUserId: dto.headUserId || null,
					isPublic: dto.isPublic ?? true,
					enrollmentCode: dto.enrollmentCode || null,
				},
				include: { head: true },
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'El nombre del departamento o el código ya están registrados',
					);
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

		// Validar jefe de departamento si se proporciona
		if (dto.headUserId) {
			await this.validateHeadUser(dto.headUserId);
		}

		// Validar consistencia de código si se cambia a restringido
		const isPublic = dto.isPublic ?? existing.isPublic;
		const enrollmentCode = dto.enrollmentCode ?? existing.enrollmentCode;

		if (isPublic === false && !enrollmentCode) {
			throw new BadRequestException(
				'Debe proporcionar un código para convertir el departamento a restringido',
			);
		}

		try {
			return await this.prisma.department.update({
				where: { id },
				data: dto,
				include: { head: true },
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

	private async validateHeadUser(userId: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
		});
		if (!user || user.role !== Role.DEPARTMENT_HEAD) {
			throw new BadRequestException(
				'El usuario asignado debe existir y tener el rol de Jefe de Departamento',
			);
		}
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
