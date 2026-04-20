import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';
import { CUID_REGEX } from '@/common/constants/regex.constants';

export class CreateDepartmentDto {
	@ApiProperty({ example: 'Ingeniería en Teleinformática' })
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	@IsNotEmpty({ message: 'El nombre es obligatorio' })
	name!: string;

	@ApiProperty({ example: '' })
	@IsOptional()
	@Matches(CUID_REGEX)
	headUserId?: string;
}
