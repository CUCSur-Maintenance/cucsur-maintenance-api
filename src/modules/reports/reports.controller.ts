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
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@/common/guards/auth.guard';
import { ReportFiltersDto } from './dto/report-filters.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';

@Controller('reports')
@UseGuards(AuthGuard)
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Post('create')
	@ApiOperation({
		summary: 'Crear un nuevo reporte (Falla o Solicitud de Servicio)',
		description:
			'Bifurca el flujo automáticamente según el tipo de reporte, rol del creador y estado de aprobación del departamento.',
	})
	create(@Body() dto: CreateReportDto, @GetUser() user: any) {
		return this.reportsService.create(dto, user);
	}

	@Get('list')
	@ApiOperation({
		summary: 'Listar reportes con paginación, filtros y búsqueda',
	})
	findAll(@Query() filters: ReportFiltersDto, @GetUser() user: any) {
		return this.reportsService.findAll(filters, user);
	}

	@Get('view/:id')
	@ApiOperation({
		summary: 'Obtener los detalles de un reporte específico y su historial de estados',
	})
	findOne(@Param('id') id: string, @GetUser() user: any) {
		return this.reportsService.findOne(id, user);
	}

	@Patch(':id')
	update(@Param('id') id: string, @Body() updateReportDto: UpdateReportDto) {
		return this.reportsService.update(id, updateReportDto);
	}

	@Delete(':id')
	remove(@Param('id') id: string) {
		return this.reportsService.remove(id);
	}
}
