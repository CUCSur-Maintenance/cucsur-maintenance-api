import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, Length } from 'class-validator';

export class StatusCommentDto {
	@ApiProperty({
		example: 'Comentario opcional sobre el cambio de estado.',
		description: 'Comentario del cambio de estado',
		required: false,
	})
	@IsString()
	@IsOptional()
	@Length(5, 500, {
		message: 'El comentario debe tener entre 5 y 500 caracteres.',
	})
	comment?: string;
}
