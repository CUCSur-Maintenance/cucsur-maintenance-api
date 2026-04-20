import {
	Injectable,
	Query,
	ConflictException,
	NotFoundException,
	BadRequestException,
} from '@nestjs/common';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { Role, Prisma } from '@prisma/client';
import { PaginationDto } from '@/common/dto/pagination.dto';

@Injectable()
export class DepartmentsService {
	constructor(private prisma: PrismaService) {}

	async create(dto: CreateDepartmentDto) {
		try {
			return await this.prisma.department.create({
				data: {
					name: dto.name,
					headUserId: dto.headUserId || null,
				},
				include: { head: true },
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'El nombre del departamento ya está registrado',
					);
				}
			}

			throw error;
		}
	}

	async findAll(@Query() paginationDto: PaginationDto) {
		const { page = 1, limit = 10 } = paginationDto;
		const skip = (page - 1) * limit;

		const [data, total] = await this.prisma.$transaction([
			this.prisma.department.findMany({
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
			this.prisma.department.count(),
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
		const department = await this.prisma.department.findUnique({
			where: { id },
			include: {
				head: true,
				// Traemos solo una "vista previa" de usuarios
				members: {
					take: 10,
					select: { id: true, name: true, role: true },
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
	async findMembers(departmentId: string, paginationDto: PaginationDto) {
		const { page = 1, limit = 10 } = paginationDto;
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
		// Si se está asignando un jefe, validar que el usuario exista y tenga el rol correcto
		if (dto.headUserId) {
			const user = await this.prisma.user.findUnique({
				where: { id: dto.headUserId },
			});
			if (!user || user.role !== Role.DEPARTMENT_HEAD) {
				throw new BadRequestException(
					'El usuario asignado debe tener el rol de Jefe de Departamento',
				);
			}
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
					throw new ConflictException('El nombre ya está en uso');
				}
			}
			throw error;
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
