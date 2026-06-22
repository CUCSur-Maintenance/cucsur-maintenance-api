import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateMyProfileDto {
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
	@IsString()
	avatarId?: string;
}
