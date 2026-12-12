import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { CreateDepartmentDto } from './create-department.dto';
import { IsBoolean, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';
import { CUID_REGEX } from '@/common/constants/regex.constants';

export class UpdateDepartmentDto extends PartialType(
	OmitType(CreateDepartmentDto, ['headUserId'] as const),
) {
	@ApiProperty({
		example: 'clv1234567890',
		nullable: true,
		required: false,
	})
	@ValidateIf((_, value) => value !== null && value !== undefined)
	@Matches(CUID_REGEX, { message: 'El ID del jefe debe ser un CUID válido' })
	@IsOptional()
	headUserId?: string | null;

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
