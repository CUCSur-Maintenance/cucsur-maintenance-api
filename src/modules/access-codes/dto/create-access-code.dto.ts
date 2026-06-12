import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { AccessCodeRole } from '@prisma/client';

export class CreateAccessCodeDto {
  @IsEnum(AccessCodeRole)
  role!: AccessCodeRole;

  @IsDateString()
  expiresAt!: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsInt()
  @Min(1)
  maxUses!: number;
}