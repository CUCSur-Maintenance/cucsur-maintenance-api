import { ApiProperty } from '@nestjs/swagger';
import { ReportType, ImpactLevel, Priority } from '@prisma/client';
import {
	IsEnum,
	IsNotEmpty,
	IsOptional,
	IsString,
	IsArray,
	IsBoolean,
	IsIn,
	Validate,
	ValidatorConstraint,
	ValidatorConstraintInterface,
	ValidationArguments,
} from 'class-validator';
import {
	Campus,
	CAMPUSES,
	FAULT_CATEGORIES,
	REPORT_CATEGORIES,
	SERVICE_CATEGORIES,
} from '@/common/constants/domain.constants';

@ValidatorConstraint({ name: 'isCategoryValidForReportType', async: false })
export class IsCategoryValidForReportType
	implements ValidatorConstraintInterface
{
	validate(category: unknown, args: ValidationArguments): boolean {
		if (typeof category !== 'string') return false;
		const obj = args.object as CreateReportDto;
		if (obj.type === ReportType.FAULT) {
			return (FAULT_CATEGORIES as readonly string[]).includes(category);
		}
		if (obj.type === ReportType.SERVICE_REQUEST) {
			return (SERVICE_CATEGORIES as readonly string[]).includes(category);
		}
		return false;
	}

	defaultMessage(args: ValidationArguments): string {
		const obj = args.object as CreateReportDto;
		if (obj.type === ReportType.FAULT) {
			return `category debe ser una categoría de falla válida (${FAULT_CATEGORIES.join(', ')})`;
		}
		if (obj.type === ReportType.SERVICE_REQUEST) {
			return `category debe ser una categoría de servicio válida (${SERVICE_CATEGORIES.join(', ')})`;
		}
		return 'category no es válida para el tipo de reporte';
	}
}

export class CreateReportDto {
	@ApiProperty({ example: 'FAULT', enum: ReportType })
	@IsEnum(ReportType)
	@IsNotEmpty()
	type: ReportType;

	@ApiProperty({
		example: 'PLUMBING',
		enum: REPORT_CATEGORIES,
		description:
			'Categoría del reporte (FaultCategory si type es FAULT, ServiceCategory si type es SERVICE_REQUEST)',
	})
	@IsString()
	@IsNotEmpty({ message: 'category es requerido' })
	@Validate(IsCategoryValidForReportType)
	category: string;

	@ApiProperty({
		example: 'Fuga de agua',
		description: 'Asunto o detalle específico del reporte',
	})
	@IsString()
	@IsNotEmpty()
	subject: string;

	@ApiProperty({
		example: 'CUCSUR_AUTLAN',
		enum: Campus,
		description: 'Sede universitaria del reporte',
	})
	@IsIn(CAMPUSES)
	@IsNotEmpty()
	sede: string;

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
		description:
			'Indica si el técnico creador desea auto-asignarse el reporte',
	})
	@IsBoolean()
	@IsOptional()
	autoAssign?: boolean;

	@ApiProperty({
		example: 'dept-123',
		required: false,
		description:
			'Departamento destino opcional cuando un DEPARTMENT_HEAD o MANAGER crea un reporte para una de sus áreas',
	})
	@IsString()
	@IsOptional()
	departmentId?: string;
}
