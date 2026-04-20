import { PartialType } from '@nestjs/mapped-types';
import { CreateDepartmentDto } from './create-department.dto';
import { IsString, IsOptional, Matches } from 'class-validator';
import { CUID_REGEX } from '@/common/constants/regex.constants';

export class UpdateDepartmentDto extends PartialType(CreateDepartmentDto) {
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	@IsOptional()
	name?: string;

	@IsOptional()
	@Matches(CUID_REGEX)
	headUserId?: string;
}
