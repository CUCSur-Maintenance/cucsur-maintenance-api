import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateNotificationDto {
	@IsString({ message: 'No tienes notificaciones' })
	@IsNotEmpty({ message: 'El mensaje es obligatorio' })
	message!: string;

	@IsString()
	userId!: string;

	@IsOptional()
	@IsString()
	reportId?: string;
}
