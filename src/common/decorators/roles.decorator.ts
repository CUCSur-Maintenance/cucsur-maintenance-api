import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

/**
 * DECORADOR @Roles()
 * Define qué roles tienen permiso para acceder a un recurso.
 * Usar primero AuthGuard:
 * Ejemplo: @Roles(AuthGuard, Role.ADMIN, Role.MANAGER)
 */
export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
