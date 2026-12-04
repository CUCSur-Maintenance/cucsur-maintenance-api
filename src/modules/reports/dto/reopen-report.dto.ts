import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class ReopenReportDto {
	@ApiProperty({
		example:
			'La falla persiste en el equipo después de la revisión técnica.',
		description:
			'Motivo obligatorio para reabrir el reporte y regresarlo a en progreso',
	})
	@Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
	@IsString()
	@IsNotEmpty({ message: 'El motivo de la reapertura es obligatorio.' })
	@Length(5, 500, {
		message: 'El motivo debe tener entre 5 y 500 caracteres.',
	})
	comment: string;
}
