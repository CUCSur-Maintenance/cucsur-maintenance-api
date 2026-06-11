import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';

@Controller('auth')
export class AuthController {
	constructor(private readonly authService: AuthService) {}

	@Get('users')
	async getUsers() {
		return this.authService.getUsers();
	}

	@Post('login')
	async login(@Body() updateAuthDto: UpdateAuthDto) {
		return this.authService.login(updateAuthDto);
	}

	@Post('register')
	async register(@Body() createAuthDto: CreateAuthDto) {
		return this.authService.register(createAuthDto);
	}

	@Delete('delete/:id')
	async deleteUser(@Param('id') id: string) {
		return (
			this.authService.deleteUser(id),
			{ message: 'Usuario eliminado correctamente' }
		);
	}
}
