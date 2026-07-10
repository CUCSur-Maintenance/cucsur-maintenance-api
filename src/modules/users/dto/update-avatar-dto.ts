import { IsString, IsHexColor, IsOptional, IsIn } from 'class-validator';

export class UpdateAvatarDto {
	@IsString()
	@IsOptional()
	head?: string;

	@IsString()
	@IsOptional()
	body?: string;

	@IsString()
	@IsOptional()
	glasses?: string;

	@IsString()
	@IsOptional()
	item?: string;

	@IsString()
	@IsOptional()
	cat?: string;

	@IsHexColor()
	@IsOptional()
	skin?: string;

	@IsHexColor()
	@IsOptional()
	hair?: string;

	@IsHexColor()
	@IsOptional()
	clothes?: string;

	@IsHexColor()
	@IsOptional()
	background?: string;
}
