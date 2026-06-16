import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SignJWT, jwtVerify } from 'jose';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { UnauthorizedException } from '@nestjs/common';

@Injectable()
export class AuthService {
	private readonly secret: Uint8Array;

	constructor(private prisma: PrismaService) {
		this.secret = new TextEncoder().encode(
			process.env.JWT_SECRET || 'mi_llave_secreta_super_segura',
		);
	}

	async login(dto: LoginDto) {
		const user = await this.prisma.user.findUnique({
			where: { email: dto.email },
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				password: true,
				departmentId: true,
			},
		});

		if (!user) {
			throw new UnauthorizedException(
				'El correo electrónico o la contraseña son incorrectos.',
			);
		}

		const isPasswordValid = await bcrypt.compare(
			dto.password!,
			user.password,
		);
		if (!isPasswordValid) {
			throw new UnauthorizedException(
				'El correo electrónico o la contraseña son incorrectos.',
			);
		}

		const token = await new SignJWT({
			id: user.id,
			email: user.email,
			role: user.role,
			departmentId: user.departmentId,
		})
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuedAt()
			.setExpirationTime('2h')
			.sign(this.secret);

		const { password, ...userWithoutPassword } = user;

		return { token, user: userWithoutPassword };
	}

	async register(data: any) {
		const hashedPassword = await bcrypt.hash(data.password!, 10);
		const user = await this.prisma.user.create({
			data: { ...data, password: hashedPassword },
		});

		return user;
	}

	async verifyToken(token: string) {
		try {
			const { payload } = await jwtVerify(token, this.secret);
			return payload;
		} catch (error) {
			throw new Error('Token is invalid or expired');
		}
	}
}
