import {
	IsEmail,
	IsString,
	IsNotEmpty,
	IsOptional,
	MinLength,
	IsIn,
} from 'class-validator';
import { TECHNICIAN_SPECIALTIES } from '@/common/constants/domain.constants';

export class RegisterDto {
	@IsString()
	@IsNotEmpty({ message: 'El nombre es obligatorio.' })
	name!: string;

	@IsEmail({}, { message: 'El correo electrónico no es válido.' })
	@IsNotEmpty({ message: 'El correo electrónico es obligatorio.' })
	email!: string;

	@IsString()
	@IsNotEmpty({ message: 'La contraseña es obligatoria.' })
	@MinLength(6, {
		message: 'La contraseña debe tener al menos 6 caracteres.',
	})
	password!: string;

	@IsString()
	@IsOptional()
	departmentId?: string;

	@IsString()
	@IsOptional()
	enrollmentCode?: string;

	@IsString()
	@IsOptional()
	accessCode?: string;

	@IsIn(TECHNICIAN_SPECIALTIES, { message: 'La especialidad no es válida.' })
	@IsOptional()
	specialty?: string;
}
