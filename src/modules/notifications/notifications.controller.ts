import {
	Controller,
	Get,
	Post,
	Body,
	Param,
	Delete,
	Patch,
	Query,
	HttpCode,
	HttpStatus,
	UseGuards,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { SubscribeDto, UnsubscribeDto } from './dto/push-subscription.dto';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';
import { AuthGuard } from '@/common/guards/auth.guard';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
	constructor(private readonly notificationsService: NotificationsService) {}

	@Post('subscribe')
	@HttpCode(HttpStatus.CREATED)
	subscribe(
		@GetUser('id') userId: string,
		@Body() subscribeDto: SubscribeDto,
	) {
		return this.notificationsService.subscribe(userId, subscribeDto);
	}

	@Delete('unsubscribe')
	@HttpCode(HttpStatus.OK)
	async unsubscribe(
		@GetUser('id') userId: string,
		@Body() unsubscribeDto: UnsubscribeDto,
	) {
		await this.notificationsService.unsubscribe(userId, unsubscribeDto.endpoint);
		return { success: true };
	}

	@Post('push-test')
	@HttpCode(HttpStatus.OK)
	async pushTest(@GetUser('id') userId: string) {
		await this.notificationsService.sendPushToUser(userId, {
			title: 'Prueba de notificación',
			body: 'Si ves esto, el Web Push está funcionando correctamente.',
		});
		return { success: true };
	}

	@Post()
	create(@Body() createNotificationDto: CreateNotificationDto) {
		return this.notificationsService.create(createNotificationDto);
	}

	// Obtener conteo de notificaciones no leídas
	@Get('unread-count')
	getUnreadCount(@GetUser('id') userId: string) {
		return this.notificationsService.getUnreadCount(userId);
	}

	// Marcar todas las notificaciones como leídas
	@Patch('read-all')
	@HttpCode(HttpStatus.OK)
	markAllAsRead(@GetUser('id') userId: string) {
		return this.notificationsService.markAllAsRead(userId);
	}

	// Eliminar todas las notificaciones
	@Delete('all')
	@HttpCode(HttpStatus.OK)
	removeAll(@GetUser('id') userId: string) {
		return this.notificationsService.removeAll(userId);
	}

	// Listar notificaciones paginadas
	@Get()
	findAll(
		@Query() paginationDto: PaginationDto,
		@GetUser('id') userId: string,
	) {
		return this.notificationsService.findAll(paginationDto, userId);
	}

	// Obtener una notificación específica
	@Get(':id')
	findOne(@Param('id') id: string, @GetUser('id') userId: string) {
		return this.notificationsService.findOne(id, userId);
	}

	// Marcar una notificación individual como leída
	@Patch(':id/read')
	@HttpCode(HttpStatus.OK)
	markAsRead(@Param('id') id: string, @GetUser('id') userId: string) {
		return this.notificationsService.markAsRead(id, userId);
	}

	// Eliminar una notificación
	@Delete(':id')
	@HttpCode(HttpStatus.OK)
	removeOne(@Param('id') id: string, @GetUser('id') userId: string) {
		return this.notificationsService.removeOne(id, userId);
	}
}
