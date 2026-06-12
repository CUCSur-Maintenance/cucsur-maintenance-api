import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SignJWT, jwtVerify } from 'jose';
import * as bcrypt from 'bcrypt';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { UnauthorizedException } from '@nestjs/common';

@Injectable()
export class AuthService {
	// Definimos secret como una propiedad privada de la clase
	private readonly secret: Uint8Array;

	constructor(private prisma: PrismaService) {
		// La inicializamos en el constructor para que esté disponible en toda la clase
		this.secret = new TextEncoder().encode(
			process.env.JWT_SECRET || 'mi_llave_secreta_super_segura',
		);
	}

	async getUsers() {
		return this.prisma.user.findMany({
			select: {
				id: true,
				email: true,
				//temporalmente mostramos el nombre, pero en un futuro se podría eliminar
				name: true,
				createdAt: true,
				updatedAt: true,
			},
		});
	}

	async login(dto: UpdateAuthDto) {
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

		// Usamos this.secret
		const token = await new SignJWT({ id: user.id, email: user.email })
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuedAt()
			.setExpirationTime('2h')
			.sign(this.secret);

		// Extraemos el password para no devolverlo en la respuesta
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
			// jose lanza errores específicos si el token expiró o es inválido, así que podemos manejar ambos casos aquí
			throw new Error('Token is invalid or expired');
		}
	}

	async deleteUser(id: string) {
		return this.prisma.user.delete({ where: { id } });
	}
}
