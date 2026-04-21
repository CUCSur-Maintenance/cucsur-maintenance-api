import {
	CanActivate,
	ExecutionContext,
	ForbiddenException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * INTERFAZ DE USUARIO AUTENTICADO
 */
interface AuthenticatedUser {
	id: string;
	email: string;
	role: Role;
	departmentId?: string;
	fullName?: string;
	[key: string]: any;
}

interface RequestWithUser extends Request {
	user?: AuthenticatedUser;
}

/**
 * ROLES GUARD
 * Revisa si el usuario autenticado tiene los roles necesarios.
 */
@Injectable()
export class RolesGuard implements CanActivate {
	constructor(private reflector: Reflector) {}

	canActivate(
		context: ExecutionContext,
	): boolean | Promise<boolean> | Observable<boolean> {
		const isPublic = this.reflector.getAllAndOverride<boolean>(
			IS_PUBLIC_KEY,
			[context.getHandler(), context.getClass()],
		);

		if (isPublic) {
			return true;
		}

		// 1. Obtener los roles requeridos definidos en @Roles()
		const requiredRoles = this.reflector.getAllAndOverride<Role[]>(
			ROLES_KEY,
			[context.getHandler(), context.getClass()],
		);

		// Si no hay roles requeridos, se permite el paso (por defecto)
		if (!requiredRoles) {
			return true;
		}

		const request = context.switchToHttp().getRequest<RequestWithUser>();
		const user = request.user;

		// 2. VALIDACIÓN: ¿Está el usuario autenticado?
		// Si no hay usuario, lanzamos 401 (Unauthorized)
		if (!user) {
			throw new UnauthorizedException('No se encontró sesión activa.');
		}

		// 3. VALIDACIÓN: ¿Tiene el usuario un rol válido?
		if (!user.role) {
			throw new ForbiddenException('Tu cuenta no tiene un rol asignado.');
		}

		// 4. VALIDACIÓN: ¿Tiene el rol permitido?
		const hasPermission = requiredRoles.includes(user.role);

		if (!hasPermission) {
			throw new ForbiddenException(
				'No tienes los permisos necesarios para esta acción.',
			);
		}

		return true;
	}
}
