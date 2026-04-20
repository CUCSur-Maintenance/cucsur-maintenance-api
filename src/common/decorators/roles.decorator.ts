import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

/**
 * DECORADOR @Roles()
 * Define qué roles tienen permiso para acceder a un recurso.
 * Usar junto con UseGuards(AuthGuard, RolesGuard).
 * Ejemplo: @Roles(Role.ADMIN, Role.MANAGER)
 */
export const ROLES_KEY = 'roles';

/*
 * Se listan los roles permitidos para ese recurso.
 * Ejemplo de uso:
 * @Roles(Role.ADMIN, Role.MANAGER)
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
