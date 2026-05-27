import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);
	app.setGlobalPrefix('api');

	app.useGlobalPipes(
		new ValidationPipe({
			whitelist: true, // Elimina automáticamente cualquier campo que no esté en el DTO
			forbidNonWhitelisted: true, // (Opcional) En lugar de solo ignorar la basura, lanza un error 400 si envían campos extra
			transform: true, // Transforma automáticamente los payloads a las clases DTO
		}),
	);

	app.enableCors({
		origin: [
			'http://localhost:3000', // Frontend Nuxt
			'http://127.0.0.1:3000', // A veces Vite/Nuxt resuelve a esta IP
			'http://localhost:3001',
			'http://127.0.0.1:3001',
			'http://localhost:3002',
			'http://127.0.0.1:3002',
			// TODO: Fase 8 - Agregar aquí el dominio de producción (ej. 'https://srmuni.edu.mx')
		],
		methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
		allowedHeaders: 'Content-Type, Authorization',
		credentials: true,
	});

	await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
