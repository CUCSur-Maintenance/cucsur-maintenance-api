import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { TechnicianSpecialty } from '@prisma/client';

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
	@IsEnum(TechnicianSpecialty)
	specialty?: TechnicianSpecialty;

	@IsOptional()
	@IsString()
	search?: string;
}
