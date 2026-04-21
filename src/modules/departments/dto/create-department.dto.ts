import { ApiProperty } from '@nestjs/swagger';
import {
	IsBoolean,
	IsNotEmpty,
	IsOptional,
	IsString,
	Matches,
} from 'class-validator';
import { CUID_REGEX } from '@/common/constants/regex.constants';

export class CreateDepartmentDto {
	@ApiProperty({ example: 'Ingeniería en Teleinformática' })
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	@IsNotEmpty({ message: 'El nombre es obligatorio' })
	name!: string;

	@ApiProperty({
		example: true,
		description: 'true = Libre, false = Restringido',
	})
	@IsBoolean({ message: 'isPublic debe ser un valor booleano' })
	@IsOptional()
	isPublic?: boolean = true;

	@ApiProperty({
		example: 'ETI2023',
		description: 'Obligatorio si isPublic es false',
	})
	@IsString({
		message: 'El código de inscripción debe ser una cadena de texto',
	})
	@IsOptional()
	enrollmentCode?: string;

	@ApiProperty({ example: 'clv1234567890' })
	@IsOptional()
	@Matches(CUID_REGEX, { message: 'El ID del jefe debe ser un CUID válido' })
	headUserId?: string;
}
