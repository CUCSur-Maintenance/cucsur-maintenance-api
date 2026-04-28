import { PaginationDto } from '@/common/dto/pagination.dto';
import { IsOptional, IsString, IsEnum, IsBoolean } from 'class-validator';
import { Role } from '@prisma/client';
import { Transform } from 'class-transformer';

export class UserFiltersDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string;

	@IsOptional()
	@IsEnum(Role)
	role?: Role;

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
}
