import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * DECORADOR @Public()
 * Marca un endpoint o controlador para saltarse la autenticación JWT.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
