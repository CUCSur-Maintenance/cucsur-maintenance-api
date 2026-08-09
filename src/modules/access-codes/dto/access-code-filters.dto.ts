import { PaginationDto } from '@/common/dto/pagination.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { AccessCodeRole } from '@prisma/client';
import { IsOptional, IsString, IsEnum, IsDateString } from 'class-validator';

export class AccessCodeFiltersDto extends PaginationDto {
	@ApiPropertyOptional({
		description:
			'Término de búsqueda para código o nombre del departamento',
	})
	@IsOptional()
	@IsString()
	search?: string;

	@ApiPropertyOptional({ enum: AccessCodeRole })
	@IsOptional()
	@IsEnum(AccessCodeRole)
	role?: AccessCodeRole;

	@ApiPropertyOptional({
		description: 'Fecha de inicio del rango de creación (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'startDate debe ser una cadena de fecha válida.' },
	)
	startDate?: string;

	@ApiPropertyOptional({
		description: 'Fecha de fin del rango de creación (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'endDate debe ser una cadena de fecha válida.' },
	)
	endDate?: string;

	@ApiPropertyOptional({
		description: 'Fecha de inicio del rango de expiración (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'expiryStartDate debe ser una cadena de fecha válida.' },
	)
	expiryStartDate?: string;

	@ApiPropertyOptional({
		description: 'Fecha de fin del rango de expiración (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'expiryEndDate debe ser una cadena de fecha válida.' },
	)
	expiryEndDate?: string;
}
