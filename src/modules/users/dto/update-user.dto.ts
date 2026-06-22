import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto';
import {
	IsBoolean,
	IsEmail,
	IsEnum,
	IsOptional,
	IsString,
	MinLength,
} from 'class-validator';

export class UpdateUserDto extends PartialType(CreateUserDto) {
	@IsOptional()
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	name?: string;

	@IsOptional()
	@IsEmail({}, { message: 'El correo debe tener un formato válido' })
	email?: string;

	@IsOptional()
	@IsString()
	@MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
	password?: string;

	@IsOptional()
	@IsBoolean({ message: 'El campo isActive debe ser un valor booleano' })
	isActive?: boolean;
}
