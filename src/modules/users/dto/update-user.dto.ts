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
import { Role } from '@prisma/client';

export class UpdateUserDto extends PartialType(CreateUserDto) {
	@IsOptional()
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	name?: string;

	@IsOptional()
	@IsEmail({}, { message: 'El correo debe tener un formato válido' })
	email?: string;

	@IsOptional()
	@IsString()
	@MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
	password?: string;

	@IsOptional()
	@IsBoolean({ message: 'El campo isActive debe ser un valor booleano' })
	isActive?: boolean;
}
