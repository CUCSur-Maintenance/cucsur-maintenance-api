import {
	CanActivate,
	ExecutionContext,
	Injectable,
	UnauthorizedException,
	InternalServerErrorException,
} from '@nestjs/common';
import { Request } from 'express';
import { jwtVerify } from 'jose';
import { Role } from '@prisma/client';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * ESTRUCTURA DEL PAYLOAD DEL JWT
 */
interface AuthenticatedUser {
	id: string;
	email: string;
	role: Role;
	departmentId?: string;
	fullName?: string;
	[key: string]: unknown;
}

/**
 * Interface extendida para incluir al usuario tipado en el Request
 */
interface RequestWithUser extends Request {
	user?: AuthenticatedUser;
}

/**
 * AUTH GUARD
 * Verifica el Access Token enviado en el header Authorization.
 */
@Injectable()
export class AuthGuard implements CanActivate {
	private jwtSecret: Uint8Array;

	constructor(private reflector: Reflector) {
		const secret = process.env.JWT_SECRET;

		if (!secret) {
			throw new InternalServerErrorException(
				'Error de configuración: JWT_SECRET no está definido en el archivo .env',
			);
		}

		this.jwtSecret = new TextEncoder().encode(secret);
	}

	async canActivate(context: ExecutionContext): Promise<boolean> {
		const isPublic = this.reflector.getAllAndOverride<boolean>(
			IS_PUBLIC_KEY,
			[context.getHandler(), context.getClass()],
		);

		if (isPublic) {
			return true;
		}

		const request = context.switchToHttp().getRequest<RequestWithUser>();

		// 1. Extraer el token (Authorization: Bearer <token>)
		const token = this.extractTokenFromHeader(request);

		if (!token) {
			throw new UnauthorizedException(
				'No se proporcionó un token de acceso.',
			);
		}

		try {
			// 2. Verificación real con 'jose' usando el secreto
			const { payload } = await jwtVerify(token, this.jwtSecret);

			// 3. Inyectar el payload (usuario) en el request
			// Castear a AuthenticatedUser para mantener el tipado estricto
			request.user = payload as unknown as AuthenticatedUser;
		} catch {
			throw new UnauthorizedException(
				'El token ha expirado o es inválido. Por favor, inicia sesión de nuevo.',
			);
		}

		return true;
	}

	/**
	 * Busca el token en el header Authorization
	 */
	private extractTokenFromHeader(request: Request): string | undefined {
		const [type, token] = request.headers.authorization?.split(' ') ?? [];
		return type === 'Bearer' ? token : undefined;
	}
}
