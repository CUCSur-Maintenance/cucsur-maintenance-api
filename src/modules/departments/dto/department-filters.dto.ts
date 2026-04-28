import { PaginationDto } from '@/common/dto/pagination.dto';
import { IsOptional, IsString, IsBoolean } from 'class-validator';

export class DepartmentFiltersDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string;

	@IsOptional()
	@IsBoolean()
	isPublic?: boolean;
}
