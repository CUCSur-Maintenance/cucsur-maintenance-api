import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, Length } from 'class-validator';

export class AssignReportDto {
	@ApiProperty({
		example: 'clx1234567890abcdef',
		description: 'ID del técnico a asignar',
	})
	@IsString()
	@IsNotEmpty({ message: 'El ID del técnico es obligatorio.' })
	assignedToId: string;

	@ApiProperty({
		example: 'Asignado para mantenimiento preventivo.',
		description: 'Comentario opcional sobre la asignación del reporte',
		required: false,
	})
	@IsString()
	@IsOptional()
	@Length(5, 500, {
		message: 'El comentario debe tener entre 5 y 500 caracteres.',
	})
	comment?: string;
}
