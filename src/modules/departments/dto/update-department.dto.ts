import { PartialType } from '@nestjs/swagger';
import { CreateDepartmentDto } from './create-department.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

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
}
