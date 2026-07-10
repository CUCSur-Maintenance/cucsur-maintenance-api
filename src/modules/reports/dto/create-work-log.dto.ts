import {
	IsString,
	IsNotEmpty,
	IsBoolean,
	IsOptional,
	MaxLength,
} from 'class-validator';

export class CreateWorkLogDto {
	@IsString()
	@IsNotEmpty({ message: 'El comentario no puede estar vacío' })
	@MaxLength(500, {
		message: 'El comentario es muy largo, máximo 500 caracteres',
	})
	comment: string;

	@IsBoolean()
	@IsOptional()
	requiresManagerAttention?: boolean = false;
}
