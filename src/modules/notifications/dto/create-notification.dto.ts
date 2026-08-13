import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateNotificationDto {
	@IsString({ message: 'El mensaje debe ser texto' })
	@IsNotEmpty({ message: 'El mensaje es obligatorio' })
	message!: string;

	@IsString()
	@IsNotEmpty({ message: 'El ID de usuario es obligatorio' })
	userId!: string;

	@IsOptional()
	@IsString()
	reportId?: string;
}
