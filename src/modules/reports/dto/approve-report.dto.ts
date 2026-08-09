import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, Length } from 'class-validator';

export class ApproveReportDto {
	@ApiProperty({
		example: 'El reporte es correcto, proceder.',
		description: 'Comentario opcional sobre la aprobación del reporte',
		required: false,
	})
	@IsString()
	@IsOptional()
	@Length(5, 500, {
		message: 'El comentario debe tener entre 5 y 500 caracteres.',
	})
	comment?: string;
}
