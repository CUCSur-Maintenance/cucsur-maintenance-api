import {
	Controller,
	Post,
	UseGuards,
	UseInterceptors,
	UploadedFiles,
	BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
	ApiBearerAuth,
	ApiConsumes,
	ApiOperation,
	ApiTags,
} from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { AuthGuard } from '@/common/guards/auth.guard';

@ApiTags('Upload')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('upload')
export class UploadController {
	@Post()
	@ApiConsumes('multipart/form-data')
	@ApiOperation({
		summary: 'Subir hasta 2 imágenes de evidencia para un reporte',
	})
	@UseInterceptors(
		FilesInterceptor('files', 2, {
			storage: diskStorage({
				destination: './uploads/files',
				filename: (req, file, callback) => {
					const uniqueSuffix =
						Date.now() + '-' + Math.round(Math.random() * 1e9);
					const ext = extname(file.originalname);
					callback(null, `evidence-${uniqueSuffix}${ext}`);
				},
			}),
			fileFilter: (req, file, callback) => {
				if (!file.mimetype.match(/\/(jpg|jpeg|png|webp)$/)) {
					return callback(
						new BadRequestException(
							'Solo se permiten archivos de imagen (JPG, PNG, WEBP).',
						),
						false,
					);
				}
				callback(null, true);
			},
			limits: {
				fileSize: 3 * 1024 * 1024,
			},
		}),
	)
	async uploadFiles(@UploadedFiles() files: Array<Express.Multer.File>) {
		if (!files || files.length === 0) {
			throw new BadRequestException(
				'No se han enviado archivos para subir.',
			);
		}

		const host = process.env.BACKEND_URL || 'http://localhost:4000';
		const urls = files.map(
			(file) => `${host}/uploads/files/${file.filename}`,
		);

		return {
			message: 'Imágenes subidas con éxito.',
			urls,
		};
	}
}
