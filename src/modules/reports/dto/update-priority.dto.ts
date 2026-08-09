import { ApiProperty } from '@nestjs/swagger';
import { Priority } from '@prisma/client';
import { IsEnum, IsNotEmpty } from 'class-validator';

export class UpdatePriorityDto {
	@ApiProperty({
		example: 'HIGH',
		enum: Priority,
		description: 'Nueva prioridad asignada al reporte',
	})
	@IsEnum(Priority, {
		message:
			'La prioridad debe ser un valor válido (LOW, NORMAL, HIGH, URGENT).',
	})
	@IsNotEmpty({ message: 'La prioridad es obligatoria.' })
	priority: Priority;
}
