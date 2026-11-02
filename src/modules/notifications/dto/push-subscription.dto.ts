import { Type } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';

export class SubscriptionKeysDto {
	@IsString()
	@IsNotEmpty()
	p256dh!: string;

	@IsString()
	@IsNotEmpty()
	auth!: string;
}

export class SubscribeDto {
	@IsString()
	@IsNotEmpty()
	endpoint!: string;

	@IsOptional()
	expirationTime?: number | null;

	@ValidateNested()
	@Type(() => SubscriptionKeysDto)
	keys!: SubscriptionKeysDto;
}

export class UnsubscribeDto {
	@IsString()
	@IsNotEmpty()
	endpoint!: string;
}
