import { IsEnum, IsNotEmpty } from 'class-validator';
import { Role } from '@prisma/client';

export class ChangeRoleDto {
	@IsNotEmpty({ message: 'El rol es obligatorio' })
	@IsEnum(Role, {
		message:
			'El rol proporcionado no es válido (MEMBER, DEPARTMENT_HEAD, TECHNICIAN, MANAGER)',
	})
	role!: Role;
}
