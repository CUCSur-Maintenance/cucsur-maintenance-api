import {
	IsEmail,
	IsIn,
	IsNotEmpty,
	IsOptional,
	IsString,
} from 'class-validator';
import { Role } from '@prisma/client';
import { TECHNICIAN_SPECIALTIES } from '@/common/constants/domain.constants';

export class CreateUserDto {
	@IsString({ message: 'El nombre debe ser una cadena de texto' })
	@IsNotEmpty({ message: 'El nombre es obligatorio' })
	name!: string;

	@IsEmail({}, { message: 'El correo debe tener un formato válido' })
	@IsNotEmpty({ message: 'El correo es obligatorio' })
	email!: string;

	@IsIn([Role.MEMBER, Role.DEPARTMENT_HEAD, Role.TECHNICIAN], {
		message:
			'El rol proporcionado no es válido (MEMBER, DEPARTMENT_HEAD, TECHNICIAN)',
	})
	role!: Role;

	@IsOptional()
	@IsString({ message: 'El identificador del departamento debe ser texto' })
	departmentId?: string;

	@IsOptional()
	@IsIn(TECHNICIAN_SPECIALTIES, {
		each: true,
		message: 'Una o más especialidades proporcionadas no son válidas',
	})
	specialties?: string[];
}
