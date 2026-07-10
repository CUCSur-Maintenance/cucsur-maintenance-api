import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { CreateAccessCodeDto } from './dto/create-access-code.dto';
import { UpdateAccessCodeDto } from './dto/update-access-code.dto';
import { AccessCodeFiltersDto } from './dto/access-code-filters.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { AccessCodeRole } from '@prisma/client';

@Injectable()
export class AccessCodesService {
	constructor(private prisma: PrismaService) {}

	async getStats() {
		const [total, departmentHeads, technicians, expired] =
			await Promise.all([
				this.prisma.accessCode.count(),
				this.prisma.accessCode.count({
					where: { role: AccessCodeRole.DEPARTMENT_HEAD },
				}),
				this.prisma.accessCode.count({
					where: { role: AccessCodeRole.TECHNICIAN },
				}),
				this.prisma.accessCode.count({
					where: { expiresAt: { lt: new Date() } },
				}),
			]);

		return {
			total,
			forDepartmentHeads: departmentHeads,
			forTechnicians: technicians,
			expired,
		};
	}

	async create(dto: CreateAccessCodeDto) {
		const { role, departmentId } = dto;
		let finalMaxUses = dto.maxUses;
		let finalDepartmentId: string | undefined = departmentId;

		if (role === 'DEPARTMENT_HEAD') {
			finalMaxUses = 1;
			if (!departmentId) {
				throw new BadRequestException(
					'El departamento es obligatorio para los jefes de departamento',
				);
			}
		}

		if (role === 'TECHNICIAN') {
			finalDepartmentId = undefined;
		}

		return this.prisma.accessCode.create({
			data: {
				role: role as any,
				expiresAt: new Date(dto.expiresAt),
				maxUses: finalMaxUses,
				departmentId: finalDepartmentId,
			},
		});
	}

	async findAll(filters: AccessCodeFiltersDto) {
		const {
			page = 1,
			limit = 10,
			search,
			role,
			startDate,
			endDate,
			expiryStartDate,
			expiryEndDate,
		} = filters;
		const skip = (page - 1) * limit;

		const conditions: any[] = [];

		if (search) {
			conditions.push({
				OR: [
					{ code: { contains: search, mode: 'insensitive' } },
					{
						department: {
							name: { contains: search, mode: 'insensitive' },
						},
					},
				],
			});
		}

		if (role) {
			conditions.push({ role });
		}

		if (startDate || endDate) {
			const dateFilter: any = {};
			if (startDate) {
				dateFilter.gte = new Date(startDate);
			}
			if (endDate) {
				const date = new Date(endDate);
				if (endDate.length === 10 && !isNaN(date.getTime())) {
					date.setUTCHours(23, 59, 59, 999);
				}
				dateFilter.lte = date;
			}
			conditions.push({ createdAt: dateFilter });
		}

		if (expiryStartDate || expiryEndDate) {
			const dateFilter: any = {};
			if (expiryStartDate) {
				dateFilter.gte = new Date(expiryStartDate);
			}
			if (expiryEndDate) {
				const date = new Date(expiryEndDate);
				if (expiryEndDate.length === 10 && !isNaN(date.getTime())) {
					date.setUTCHours(23, 59, 59, 999);
				}
				dateFilter.lte = date;
			}
			conditions.push({ expiresAt: dateFilter });
		}

		const where = conditions.length > 0 ? { AND: conditions } : {};

		const [data, total] = await this.prisma.$transaction([
			this.prisma.accessCode.findMany({
				where,
				skip,
				take: limit,
				include: {
					department: {
						select: { id: true, name: true },
					},
				},
				orderBy: { createdAt: 'desc' },
			}),
			this.prisma.accessCode.count({ where }),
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
		const accessCode = await this.prisma.accessCode.findUnique({
			where: { id },
		});

		if (!accessCode) {
			throw new NotFoundException(`Access code with id ${id} not found`);
		}
		return accessCode;
	}

	async update(id: string, dto: UpdateAccessCodeDto) {
		const { departmentId, expiresAt, ...rest } = dto;

		return this.prisma.accessCode.update({
			where: { id },
			data: {
				...rest,

				expiresAt: expiresAt ? new Date(expiresAt) : undefined,

				...(departmentId && {
					department: {
						connect: { id: departmentId },
					},
				}),
			},
		});
	}

	async remove(id: string) {
		try {
			await this.prisma.accessCode.delete({
				where: { id },
			});

			return {
				message: `Access code with id ${id} has been deleted`,
			};
		} catch {
			throw new NotFoundException(`Access code with id ${id} not found`);
		}
	}
}
