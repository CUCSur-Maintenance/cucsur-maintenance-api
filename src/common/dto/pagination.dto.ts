import { IsOptional, IsPositive, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginationDto {
	@IsOptional()
	@IsPositive()
	@Min(1)
	@Max(30)
	@Type(() => Number)
	limit?: number = 10;

	@IsOptional()
	@Min(1)
	@Type(() => Number)
	page?: number = 1;
}
