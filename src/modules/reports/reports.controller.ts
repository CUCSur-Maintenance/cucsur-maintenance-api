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
	Res,
	StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { ReportsService } from './reports.service';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdatePriorityDto } from './dto/update-priority.dto';
import { ApproveReportDto } from './dto/approve-report.dto';
import { RejectReportDto } from './dto/reject-report.dto';
import { ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { ReportFiltersDto } from './dto/report-filters.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';
import type { ActiveUser } from '@/interface/active-user.interface';
import { CreateWorkLogDto } from './dto/create-work-log.dto';
import { AssignReportDto } from './dto/assign-report.dto';
import { StatusCommentDto } from './dto/status-comment.dto';
import { ReopenReportDto } from './dto/reopen-report.dto';

@Controller('reports')
@UseGuards(AuthGuard, RolesGuard)
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Post('create')
	@ApiOperation({
		summary: 'Crear un nuevo reporte (Falla o Solicitud de Servicio)',
		description:
			'Bifurca el flujo automáticamente según el tipo de reporte, rol del creador y estado de aprobación del departamento.',
	})
	create(@Body() dto: CreateReportDto, @GetUser() user: ActiveUser) {
		return this.reportsService.create(dto, user);
	}

	@Get('list')
	@ApiOperation({
		summary: 'Listar reportes con paginación, filtros y búsqueda',
	})
	findAll(@Query() filters: ReportFiltersDto, @GetUser() user: ActiveUser) {
		return this.reportsService.findAll(filters, user);
	}

	@Get('export')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary:
			'Exportar reportes a Excel con los mismos filtros y visibilidad que el listado',
	})
	async exportToExcel(
		@Query() filters: ReportFiltersDto,
		@GetUser() user: ActiveUser,
		@Res({ passthrough: true }) res: Response,
	) {
		const buffer = await this.reportsService.exportToExcel(filters, user);

		res.setHeader(
			'Content-Type',
			'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		);
		res.setHeader(
			'Content-Disposition',
			'attachment; filename="reportes.xlsx"',
		);

		return new StreamableFile(buffer);
	}

	@Get('faults/stats')
	@ApiOperation({
		summary: 'Obtener estadísticas de fallas de mantenimiento',
	})
	getFaultsStats(
		@GetUser() user: ActiveUser,
		@Query('departmentId') departmentId?: string,
	) {
		return this.reportsService.getFaultsStats(user, departmentId);
	}

	@Get('services/stats')
	@ApiOperation({
		summary: 'Obtener estadísticas de solicitudes de servicio',
	})
	getServicesStats(
		@GetUser() user: ActiveUser,
		@Query('departmentId') departmentId?: string,
	) {
		return this.reportsService.getServicesStats(user, departmentId);
	}

	@Get(':id/view')
	@ApiOperation({
		summary:
			'Obtener los detalles de un reporte específico y su historial de estados',
	})
	findOne(@Param('id') id: string, @GetUser() user: ActiveUser) {
		return this.reportsService.findOne(id, user);
	}

	@Patch(':id/reject')
	@Roles(Role.DEPARTMENT_HEAD, Role.MANAGER)
	@ApiOperation({
		summary: 'Rechazar un reporte',
	})
	reject(
		@Param('id') id: string,
		@Body() rejectReportDto: RejectReportDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.reject(id, rejectReportDto, user);
	}

	@Patch(':id/approve')
	@Roles(Role.DEPARTMENT_HEAD, Role.MANAGER)
	@ApiOperation({
		summary: 'Aprobar un reporte y va a la cola del Servicios Generales',
	})
	approve(
		@Param('id') id: string,
		@Body() approveReportDto: ApproveReportDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.approve(id, approveReportDto, user);
	}

	@Post(':id/logs')
	@Roles(Role.TECHNICIAN)
	@ApiOperation({
		summary: 'Agregar un comentario de trabajo al reporte',
	})
	addWorkLog(
		@Param('id') reportId: string,
		@Body() dto: CreateWorkLogDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.addWorkLog(reportId, dto, user);
	}

	@Patch(':id/assign')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary: 'Asignar un técnico a un reporte aprobado',
	})
	assign(
		@Param('id') id: string,
		@Body() dto: AssignReportDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.assign(id, dto, user);
	}

	@Patch(':id/reassign')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary: 'Reasignar un técnico a un reporte',
	})
	reassign(
		@Param('id') id: string,
		@Body() dto: AssignReportDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.reassign(id, dto, user);
	}

	@Patch(':id/start')
	@Roles(Role.TECHNICIAN, Role.MANAGER)
	@ApiOperation({
		summary: 'Iniciar el trabajo en un reporte asignado',
	})
	start(
		@Param('id') id: string,
		@Body() dto: StatusCommentDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.start(id, dto, user);
	}

	@Patch(':id/resolve')
	@Roles(Role.TECHNICIAN, Role.MANAGER)
	@ApiOperation({
		summary: 'Marcar un reporte en progreso como resuelto',
	})
	resolve(
		@Param('id') id: string,
		@Body() dto: StatusCommentDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.resolve(id, dto, user);
	}

	@Patch(':id/close')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary: 'Verificar y cerrar un reporte resuelto',
	})
	close(
		@Param('id') id: string,
		@Body() dto: StatusCommentDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.close(id, dto, user);
	}

	@Patch(':id/reopen')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary:
			'Reabrir un reporte resuelto regresándolo a en progreso con motivo obligatorio',
	})
	reopen(
		@Param('id') id: string,
		@Body() dto: ReopenReportDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.reopen(id, dto, user);
	}

	@Patch(':id/cancel')
	@Roles(Role.MEMBER, Role.MANAGER)
	@ApiOperation({
		summary: 'Cancelar un reporte (por el creador o manager)',
	})
	cancel(
		@Param('id') id: string,
		@Body() dto: StatusCommentDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.cancel(id, dto, user);
	}

	@Patch(':id/priority')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary: 'Cambiar la prioridad de un reporte',
	})
	updatePriority(
		@Param('id') id: string,
		@Body() dto: UpdatePriorityDto,
		@GetUser() user: ActiveUser,
	) {
		return this.reportsService.updatePriority(id, dto, user);
	}

	@Delete(':id/remove')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary:
			'Eliminar un reporte en estado CANCELADO o CERRADO (solo MANAGER)',
	})
	remove(@Param('id') id: string) {
		return this.reportsService.remove(id);
	}
}
