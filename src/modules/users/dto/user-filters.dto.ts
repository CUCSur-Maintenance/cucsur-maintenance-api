import { PaginationDto } from '@/common/dto/pagination.dto';
import { IsOptional, IsString, IsEnum, IsBoolean, IsIn } from 'class-validator';
import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';
import { TECHNICIAN_SPECIALTIES } from '@/common/constants/domain.constants';

export class UserFiltersDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string;

	@IsOptional()
	@Transform(({ value }) => {
		if (typeof value === 'string') {
			return value.split(',').map((v) => v.trim());
		}
		return value;
	})
	@IsEnum(Role, { each: true })
	role?: Role | Role[];

	@IsOptional()
	@IsString()
	departmentId?: string;

	@IsOptional()
	@Transform(({ value }) => {
		if (value === 'true') return true;
		if (value === 'false') return false;
		return value;
	})
	@IsBoolean()
	isActive?: boolean;

	@IsOptional()
	@IsIn(TECHNICIAN_SPECIALTIES, {
		message: 'La especialidad debe ser un valor válido.',
	})
	specialty?: string;
}
