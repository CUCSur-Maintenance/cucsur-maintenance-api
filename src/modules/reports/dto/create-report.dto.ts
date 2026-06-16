import { ApiProperty } from '@nestjs/swagger';
import {
	ReportType,
	Campus,
	ImpactLevel,
	FaultType,
	ServiceType,
	Priority,
} from '@prisma/client';
import {
	IsEnum,
	IsNotEmpty,
	IsOptional,
	IsString,
	IsArray,
	ValidateIf,
	IsBoolean,
} from 'class-validator';

export class CreateReportDto {
	@ApiProperty({ example: 'FAULT', enum: ReportType })
	@IsEnum(ReportType)
	@IsNotEmpty()
	type: ReportType;

	@ApiProperty({
		example: 'Fuga de Agua',
		description: 'Subcategoría o concepto específico del reporte',
	})
	@IsString()
	@IsNotEmpty()
	subcategory: string;

	@ApiProperty({
		example: 'CUCSUR_AUTLAN',
		enum: Campus,
		description: 'Sede universitaria del reporte',
	})
	@IsEnum(Campus)
	@IsNotEmpty()
	sede: Campus;

	@ApiProperty({
		example: 'Edificio B, Aula 101',
		description: 'Ubicación específica (edificio, piso, aula, área)',
	})
	@IsString()
	@IsNotEmpty()
	location: string;

	@ApiProperty({
		example: 'El tomacorriente de la pared norte no tiene corriente.',
		description: 'Descripción detallada del problema o solicitud',
	})
	@IsString()
	@IsNotEmpty()
	description: string;

	@ApiProperty({
		example: ['https://bucket.s3.amazonaws.com/evidencia1.jpg'],
		description: 'Lista de URLs de las imágenes subidas como evidencia',
		required: false,
		type: [String],
	})
	@IsArray()
	@IsString({ each: true })
	@IsOptional()
	evidenceUrls?: string[];

	@ApiProperty({
		example: 'LOW',
		enum: ImpactLevel,
		description: 'Nivel de impacto percibido (Por defecto es LOW)',
		required: false,
	})
	@IsEnum(ImpactLevel)
	@IsOptional()
	impact?: ImpactLevel;

	// Validations

	@ApiProperty({
		example: 'NORMAL',
		enum: Priority,
		required: false,
		description: 'Prioridad asignada al reporte',
	})
	@IsEnum(Priority)
	@IsOptional()
	priority?: Priority;

	@ApiProperty({
		example: false,
		required: false,
		description: 'Indica si el técnico creador desea auto-asignarse el reporte',
	})
	@IsBoolean()
	@IsOptional()
	autoAssign?: boolean;

	@ApiProperty({
		example: 'PLUMBING',
		enum: FaultType,
		required: false,
		description: 'Obligatorio solo si type es FAULT',
	})
	@ValidateIf((o) => o.type === ReportType.FAULT)
	@IsEnum(FaultType)
	@IsNotEmpty({ message: 'faultType es requerido cuando el tipo es FAULT' })
	faultType?: FaultType;

	@ApiProperty({
		example: 'WATER',
		enum: ServiceType,
		required: false,
		description: 'Obligatorio solo si type es SERVICE_REQUEST',
	})
	@ValidateIf((o) => o.type === ReportType.SERVICE_REQUEST)
	@IsEnum(ServiceType)
	@IsNotEmpty({
		message: 'serviceType es requerido cuando el tipo es SERVICE_REQUEST',
	})
	serviceType?: ServiceType;
}
