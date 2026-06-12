import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { CreateAccessCodeDto } from './dto/create-access-code.dto';
import { UpdateAccessCodeDto } from './dto/update-access-code.dto';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class AccessCodesService {
	constructor(private prisma: PrismaService) {}

	async create(dto: CreateAccessCodeDto) {
		const { role, departmentId } = dto;
		let finalMaxUses = dto.maxUses;
		let finalDepartmentId: string | undefined = departmentId;

		//Regla 1 de Jefes de departamento
		if (role === 'DEPARTMENT_HEAD') {
			finalMaxUses = 1;
			if (!departmentId) {
				throw new BadRequestException(
					'El departamento es obligatorio para los jefes de departamento',
				);
			}
		}

		//Regla 2 de Técnicos
		if (role === 'TECHNICIAN') {
			finalDepartmentId = undefined; //no se atan a un departamento especifico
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

	async findAll(page = 1, limit = 10) {
		const skip = (page - 1) * limit;

		const [data, total] = await this.prisma.accessCode
			.findMany({
				skip,
				take: limit,
				orderBy: {
					createdAt: 'desc',
				},
			})
			.then(async (data) => {
				const total = await this.prisma.accessCode.count();
				return [data, total];
			});

		return {
			data,
			meta: {
				total,
				page,
				limit,
				totalPages: Math.ceil(Number(total) / Number(limit)),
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
