import { Injectable } from '@nestjs/common';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class NotificationsService {
	constructor(private readonly prisma: PrismaService) {}

	async create(createNotificationDto: CreateNotificationDto) {
		const { message, userId, reportId } = createNotificationDto;

		return this.prisma.notification.create({
			data: {
				message,
				userId,
				reportId,
			},
		});
	}

	async findAll(pagination: PaginationDto, userId?: string) {
		const { page = 1, limit = 10 } = pagination;
		const skip = (page - 1) * limit;

		const where = userId ? { userId } : {};

		const [data, total] = await Promise.all([
			this.prisma.notification.findMany({
				where,
				skip,
				take: limit,
				orderBy: {
					createdAt: 'desc',
				},
				include: {
					report: true,
				},
			}),
			this.prisma.notification.count({ where }),
		]);
		const lastPage = Math.ceil(total / limit) || 1;
		return {
			data,
			meta: {
				total,
				page,
				limit,
				lastPage,
				hasNextPage: page < Math.ceil(total / limit),
				hasPreviousPage: page > 1,
			},
		};
	}

	findOne(id: number) {
		return `This action returns a #${id} notification`;
	}

	update(id: number, updateNotificationDto: UpdateNotificationDto) {
		return `This action updates a #${id} notification`;
	}

	remove(id: number) {
		return `This action removes a #${id} notification`;
	}
}
