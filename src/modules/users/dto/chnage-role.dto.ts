import { IsEnum, IsNotEmpty, IsOptional } from 'class-validator';
import { Role } from '@prisma/client';
import { TechnicianSpecialty } from '@/common/constants/domain.constants';

export class ChangeRoleDto {
	@IsNotEmpty({ message: 'El rol es obligatorio' })
	@IsEnum(Role, {
		message:
			'El rol proporcionado no es válido (MEMBER, DEPARTMENT_HEAD, TECHNICIAN, MANAGER)',
	})
	role!: Role;

	@IsOptional()
	@IsEnum(TechnicianSpecialty, {
		message: 'La especialidad proporcionada no es válida',
	})
	specialty?: TechnicianSpecialty;
}
