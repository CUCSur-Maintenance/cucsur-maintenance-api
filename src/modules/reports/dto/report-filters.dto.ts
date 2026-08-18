import { PaginationDto } from '@/common/dto/pagination.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
	ReportType,
	ReportStatus,
	Priority,
	ImpactLevel,
} from '@prisma/client';
import { Transform } from 'class-transformer';
import {
	IsOptional,
	IsString,
	IsEnum,
	IsDateString,
	IsIn,
} from 'class-validator';
import {
	Campus,
	CAMPUSES,
	FaultType,
	FAULT_TYPES,
	ServiceType,
	SERVICE_TYPES,
} from '@/common/constants/domain.constants';

export class ReportFiltersDto extends PaginationDto {
	@ApiPropertyOptional({
		description:
			'Término de búsqueda para subcategoría, ubicación, creador, técnico o departamento',
	})
	@IsOptional()
	@IsString()
	search?: string;

	@ApiPropertyOptional({ enum: ReportType })
	@IsOptional()
	@IsEnum(ReportType)
	type?: ReportType;

	@ApiPropertyOptional({ enum: ReportStatus, isArray: true })
	@IsOptional()
	@Transform(({ value }) => {
		if (typeof value === 'string') {
			return value.split(',').map((v) => v.trim() as ReportStatus);
		}
		return value;
	})
	@IsEnum(ReportStatus, { each: true })
	status?: ReportStatus | ReportStatus[];

	@ApiPropertyOptional({ enum: Priority })
	@IsOptional()
	@IsEnum(Priority)
	priority?: Priority;

	@ApiPropertyOptional({ enum: ImpactLevel })
	@IsOptional()
	@IsEnum(ImpactLevel)
	impact?: ImpactLevel;

	@ApiPropertyOptional({
		enum: FaultType,
		description: 'Filtrar por tipo de falla',
	})
	@IsOptional()
	@IsIn(FAULT_TYPES)
	faultType?: string;

	@ApiPropertyOptional({
		enum: ServiceType,
		description: 'Filtrar por tipo de servicio',
	})
	@IsOptional()
	@IsIn(SERVICE_TYPES)
	serviceType?: string;

	@ApiPropertyOptional({ enum: Campus, description: 'Filtrar por sede' })
	@IsOptional()
	@IsIn(CAMPUSES)
	sede?: string;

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

	@ApiPropertyOptional({
		description:
			'Periodo predefinido: 7d (última semana), 1m (último mes), 6m (últimos 6 meses), 1y (último año). Ignora startDate/endDate.',
		enum: ['7d', '1m', '6m', '1y'],
	})
	@IsOptional()
	@IsIn(['7d', '1m', '6m', '1y'], {
		message: 'period debe ser 7d, 1m, 6m o 1y',
	})
	period?: string;

	@ApiPropertyOptional({
		description: 'Fecha de inicio del rango de búsqueda (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'startDate debe ser una cadena de fecha válida.' },
	)
	startDate?: string;

	@ApiPropertyOptional({
		description: 'Fecha de fin del rango de búsqueda (ISO-8601)',
	})
	@IsOptional()
	@IsDateString(
		{},
		{ message: 'endDate debe ser una cadena de fecha válida.' },
	)
	endDate?: string;
}
