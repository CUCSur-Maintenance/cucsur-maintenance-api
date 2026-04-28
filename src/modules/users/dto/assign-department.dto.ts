import { IsString, IsOptional } from 'class-validator';

export class AssignDepartmentDto {
	@IsOptional()
	@IsString({ message: 'El identificador del departamento debe ser texto' })
	departmentId?: string | null;
}
