import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, Length } from 'class-validator';

export class RejectReportDto {
	@ApiProperty({
		example:
			'El reporte carece de descripción detallada o la ubicación es errónea.',
		description: 'Motivo obligatorio para rechazar el reporte',
	})
	@IsString()
	@IsNotEmpty({ message: 'El motivo del rechazo es obligatorio.' })
	@Length(5, 250, {
		message: 'El motivo debe ser detallado (mínimo 5 caracteres).',
	})
	comment: string;
}
