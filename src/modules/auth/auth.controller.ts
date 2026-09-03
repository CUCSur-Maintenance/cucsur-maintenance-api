import { Controller, Post, Body } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ValidateCodeDto } from './dto/validate-code.dto';

import { AuthResponse, ApiSuccessResponse } from './entities/auth.entity';

@Controller('auth')
export class AuthController {
	constructor(private readonly authService: AuthService) {}

	@Post('login')
	async login(@Body() dto: LoginDto): Promise<AuthResponse> {
		return this.authService.login(dto);
	}

	@Post('register')
	async register(@Body() dto: RegisterDto): Promise<ApiSuccessResponse> {
		return this.authService.register(dto);
	}

	@Post('validate-code')
	async validateCode(@Body() dto: ValidateCodeDto) {
		return this.authService.validateAccessCode(dto.code);
	}
}
