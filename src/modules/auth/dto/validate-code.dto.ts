import { IsNotEmpty, IsString } from 'class-validator';

export class ValidateCodeDto {
	@IsString()
	@IsNotEmpty({ message: 'El código es obligatorio.' })
	code!: string;
}
