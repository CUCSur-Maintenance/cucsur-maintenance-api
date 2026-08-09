import { PartialType } from '@nestjs/swagger';
import { CreateDepartmentDto } from './create-department.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class UpdateDepartmentDto extends PartialType(CreateDepartmentDto) {
	@ApiProperty({
		example: false,
		description:
			'¿Las fallas requieren aprobación previa del Jefe del departamento?',
		required: false,
	})
	@IsBoolean()
	@IsOptional()
	requiresApproval?: boolean;

	@ApiProperty({
		example: 'banner-001',
		description:
			'ID de la imagen de portada. Opcional: si no se envía, el frontend usa una imagen por defecto',
		required: false,
	})
	@IsString()
	@IsOptional()
	bannerId?: string | null;
}
