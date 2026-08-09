import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { TECHNICIAN_SPECIALTIES } from '@/common/constants/domain.constants';

export class TechnicianFiltersDto {
	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	page?: number = 1;

	@IsOptional()
	@Type(() => Number)
	@IsInt()
	@Min(1)
	limit?: number = 10;

	@IsOptional()
	@IsIn(TECHNICIAN_SPECIALTIES)
	specialty?: string;

	@IsOptional()
	@IsString()
	search?: string;
}
