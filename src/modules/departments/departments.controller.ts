import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	UseGuards,
	Query,
	UploadedFile,
	UseInterceptors,
	Res,
	BadRequestException,
	StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import type { Response } from 'express';
import { ApiConsumes, ApiOperation } from '@nestjs/swagger';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { Role } from '@prisma/client';
import { DepartmentFiltersDto } from './dto/department-filters.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';
import type { ActiveUser } from '@/interface/active-user.interface';

@Controller('departments')
@UseGuards(AuthGuard, RolesGuard)
export class DepartmentsController {
	constructor(private readonly departmentsService: DepartmentsService) {}

	@Post('create')
	@Roles(Role.MANAGER)
	create(@Body() createDepartmentDto: CreateDepartmentDto) {
		return this.departmentsService.create(createDepartmentDto);
	}

	@Post('import')
	@Roles(Role.MANAGER)
	@ApiConsumes('multipart/form-data')
	@ApiOperation({
		summary:
			'Importar departamentos desde un Excel (.xlsx) y devolver el archivo con el resultado',
	})
	@UseInterceptors(
		FileInterceptor('file', {
			storage: memoryStorage(),
			fileFilter: (req, file, callback) => {
				if (extname(file.originalname).toLowerCase() !== '.xlsx') {
					return callback(
						new BadRequestException(
							'Solo se permiten archivos Excel (.xlsx)',
						),
						false,
					);
				}
				callback(null, true);
			},
			limits: { fileSize: 2 * 1024 * 1024 },
		}),
	)
	async importFromExcel(
		@UploadedFile() file: Express.Multer.File,
		@Res({ passthrough: true }) res: Response,
	) {
		if (!file) {
			throw new BadRequestException('No se ha enviado el archivo Excel');
		}

		const result = await this.departmentsService.importFromExcel(file);

		res.setHeader(
			'Content-Type',
			'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		);
		res.setHeader(
			'Content-Disposition',
			'attachment; filename="resultado-importacion-departamentos.xlsx"',
		);
		res.setHeader('X-Total', String(result.total));
		res.setHeader('X-Created', String(result.created));
		res.setHeader('X-Failed', String(result.failed));

		if (result.failed > 0) {
			res.status(400);
		}

		return new StreamableFile(result.buffer);
	}

	@Get('list')
	@Roles(Role.MANAGER)
	findAll(@Query() filters: DepartmentFiltersDto) {
		return this.departmentsService.findAll(filters);
	}

	@Get('my')
	@Roles(Role.DEPARTMENT_HEAD, Role.MANAGER)
	findMyDepartments(@GetUser() requester: ActiveUser) {
		return this.departmentsService.findMyDepartments(requester);
	}

	@Get('stats')
	@Roles(Role.MANAGER)
	getStats() {
		return this.departmentsService.getStats();
	}

	@Get(':id/view')
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	findOne(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.departmentsService.findOne(id, requester);
	}

	@Get('public/list')
	@Public()
	findPublicDepartments() {
		return this.departmentsService.findPublicDepartments();
	}

	@Patch(':id/edit')
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	update(
		@Param('id') id: string,
		@Body() updateDepartmentDto: UpdateDepartmentDto,
		@GetUser() requester: ActiveUser,
	) {
		return this.departmentsService.update(
			id,
			updateDepartmentDto,
			requester,
		);
	}

	@Delete('delete/:id')
	@Roles(Role.MANAGER)
	remove(@Param('id') id: string) {
		return this.departmentsService.remove(id);
	}
}
