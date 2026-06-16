import { PaginationDto } from '@/common/dto/pagination.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
	ReportType,
	ReportStatus,
	Priority,
	ImpactLevel,
	FaultType,
	ServiceType,
	Campus,
} from '@prisma/client';
import { IsOptional, IsString, IsEnum } from 'class-validator';

export class ReportFiltersDto extends PaginationDto {
	@ApiPropertyOptional({
		description:
			'Término de búsqueda para descripción, subcategoría, ubicación, creador, técnico o departamento',
	})
	@IsOptional()
	@IsString()
	search?: string;

	@ApiPropertyOptional({ enum: ReportType })
	@IsOptional()
	@IsEnum(ReportType)
	type?: ReportType;

	@ApiPropertyOptional({ enum: ReportStatus })
	@IsOptional()
	@IsEnum(ReportStatus)
	status?: ReportStatus;

	@ApiPropertyOptional({ enum: Priority })
	@IsOptional()
	@IsEnum(Priority)
	priority?: Priority;

	@ApiPropertyOptional({ enum: ImpactLevel })
	@IsOptional()
	@IsEnum(ImpactLevel)
	impact?: ImpactLevel;

	@ApiPropertyOptional({ enum: FaultType })
	@IsOptional()
	@IsEnum(FaultType)
	faultType?: FaultType;

	@ApiPropertyOptional({ enum: ServiceType })
	@IsOptional()
	@IsEnum(ServiceType)
	serviceType?: ServiceType;

	@ApiPropertyOptional({ enum: Campus })
	@IsOptional()
	@IsEnum(Campus)
	sede?: Campus;

	@ApiPropertyOptional({ description: 'Filtrar por ID del departamento' })
	@IsOptional()
	@IsString()
	departmentId?: string;

	@ApiPropertyOptional({ description: 'Filtrar por ID del técnico asignado' })
	@IsOptional()
	@IsString()
	assignedToId?: string;

	@ApiPropertyOptional({ description: 'Filtrar por ID del creador' })
	@IsOptional()
	@IsString()
	createdById?: string;
}
