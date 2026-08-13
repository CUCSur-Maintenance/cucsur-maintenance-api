import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	Query,
	HttpCode,
	HttpStatus,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { UpdateNotificationDto } from './dto/update-notification.dto';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';

@Controller('notifications')
export class NotificationsController {
	constructor(private readonly notificationsService: NotificationsService) {}

	@Post()
	@HttpCode(HttpStatus.CREATED)
	create(
		@Body() createNotificationDto: CreateNotificationDto,
		@GetUser('id') userId: string,
	) {
		return this.notificationsService.create(createNotificationDto, userId);
	}

	@Get()
	findAll(
		@Query() paginationDto: PaginationDto,
		@GetUser('id') userId: string,
	) {
		return this.notificationsService.findAll(paginationDto, userId);
	}

	@Get(':id')
	findOne(@Param('id') id: string) {
		return this.notificationsService.findOne(+id);
	}

	@Patch(':id')
	update(
		@Param('id') id: string,
		@Body() updateNotificationDto: UpdateNotificationDto,
	) {
		return this.notificationsService.update(+id, updateNotificationDto);
	}

	//Eliminar todas las notificaciones
	@Delete('all')
	@HttpCode(HttpStatus.OK)
	removeAll(@GetUser('id') userId: string) {
		return this.notificationsService.removeAll(userId);
	}

	//Eliminar una  notificacione
	@Delete('id')
	@HttpCode(HttpStatus.OK)
	removeOne(@Param('id') id: string, @GetUser('id') userId: string) {
		return this.notificationsService.removeOne(id, userId);
	}
}
