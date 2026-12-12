import {
	Injectable,
	NotFoundException,
	ForbiddenException,
	BadRequestException,
} from '@nestjs/common';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdatePriorityDto } from './dto/update-priority.dto';
import { ApproveReportDto } from './dto/approve-report.dto';
import { RejectReportDto } from './dto/reject-report.dto';
import { PrismaService } from '@/prisma/prisma.service';
import {
	ReportStatus,
	ReportType,
	Role,
	Priority,
	ImpactLevel,
} from '@prisma/client';
import { getMatchingCategories } from '@/common/constants/domain.constants';
import { ReportFiltersDto } from './dto/report-filters.dto';
import { ActiveUser } from '@/interface/active-user.interface';
import { CreateWorkLogDto } from './dto/create-work-log.dto';
import { AssignReportDto } from './dto/assign-report.dto';
import { StatusCommentDto } from './dto/status-comment.dto';
import { ReopenReportDto } from './dto/reopen-report.dto';
import * as path from 'path';
import { unlink } from 'fs/promises';
import * as ExcelJS from 'exceljs';
import { NotificationsService } from '../notifications/notifications.service';
import {
	getHeadedDepartmentIds,
	resolveHeadScopedDepartmentIds,
} from '@/common/utils/department-scope.util';

@Injectable()
export class ReportsService {
	constructor(
		private prisma: PrismaService,
		private readonly notificationsService: NotificationsService,
	) {}

	async create(dto: CreateReportDto, creator: ActiveUser) {
		if (!creator) {
			throw new NotFoundException('Usuario creador no encontrado.');
		}

		let targetDepartmentId: string | null = creator.departmentId ?? null;

		if (dto.departmentId !== undefined) {
			if (creator.role === Role.DEPARTMENT_HEAD) {
				const headedIds = await getHeadedDepartmentIds(
					this.prisma,
					creator.id,
				);
				if (!headedIds.includes(dto.departmentId)) {
					throw new ForbiddenException(
						'No tienes permisos para crear reportes en este departamento.',
					);
				}
				targetDepartmentId = dto.departmentId;
			} else if (creator.role === Role.MANAGER) {
				const deptExists = await this.prisma.department.findUnique({
					where: { id: dto.departmentId },
					select: { id: true },
				});
				if (!deptExists) {
					throw new NotFoundException(
						'El departamento especificado no existe.',
					);
				}
				targetDepartmentId = dto.departmentId;
			} else if (dto.departmentId !== creator.departmentId) {
				throw new ForbiddenException(
					'No tienes permisos para seleccionar el departamento del reporte.',
				);
			}
		}

		let initialStatus: ReportStatus = ReportStatus.PENDING_APPROVAL;
		let slaDeadline: Date | null = null;
		let finalPriority: Priority = dto.priority || Priority.NORMAL;
		let assignedToId: string | null = null;
		let logComment = 'Reporte registrado.';

		// Case A: The creator is a TECHNICIAN
		if (creator.role === Role.TECHNICIAN) {
			initialStatus = ReportStatus.APPROVED;
			logComment =
				'Reporte levantado por personal técnico (Omite aprobación de jefatura).';

			if (dto.autoAssign) {
				initialStatus = ReportStatus.ASSIGNED;
				assignedToId = creator.id;
				logComment =
					'Reporte levantado y auto-asignado por el técnico creador.';
			}
		}
		// Case B: The user does not have a department
		else if (!targetDepartmentId) {
			initialStatus = ReportStatus.APPROVED;
			finalPriority = Priority.LOW;
			logComment =
				'Falla registrada por usuario sin departamento activo. Enviado a cola de asignación con prioridad administrativa BAJA.';
		}
		// Case C: The report type is a service request
		else if (dto.type === ReportType.SERVICE_REQUEST) {
			initialStatus = ReportStatus.APPROVED;
			logComment =
				'Solicitud de servicio registrada (va directo al Encargado).';
		}
		// Case D: The report type is a fault
		else if (dto.type === ReportType.FAULT) {
			// ponytail: Querying department requiresApproval dynamically here saves a user database lookup entirely.
			const dept = await this.prisma.department.findUnique({
				where: { id: targetDepartmentId },
				select: { requiresApproval: true },
			});
			const bypassApproval = dept?.requiresApproval === false;

			if (bypassApproval) {
				initialStatus = ReportStatus.APPROVED;
				logComment =
					'Falla registrada. Flujo rápido activado para este departamento (Sin aprobación de Jefe).';
			} else {
				initialStatus = ReportStatus.PENDING_APPROVAL;
				slaDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
				logComment =
					'Falla registrada. En espera de revisión y aprobación del Jefe de Departamento.';
			}
		}

		return this.prisma.$transaction(async (tx) => {
			const report = await tx.report.create({
				data: {
					type: dto.type,
					category: dto.category,
					subject: dto.subject,
					sede: dto.sede,
					location: dto.location,
					description: dto.description,
					evidenceUrls: dto.evidenceUrls || [],
					impact: dto.impact || ImpactLevel.LOW,
					priority: finalPriority,
					status: initialStatus,
					slaDeadline,
					createdById: creator.id,
					departmentId: targetDepartmentId,
					assignedToId: assignedToId,
				},
			});

			await tx.reportStatusHistory.create({
				data: {
					status: initialStatus,
					comment: logComment,
					reportId: report.id,
					changedById: creator.id,
				},
			});

			return { success: true, id: report.id };
		});
	}

	async getFaultsStats(user: ActiveUser, departmentId?: string) {
		return this.getReportStats(ReportType.FAULT, user, departmentId);
	}

	async getServicesStats(user: ActiveUser, departmentId?: string) {
		return this.getReportStats(
			ReportType.SERVICE_REQUEST,
			user,
			departmentId,
		);
	}

	private async getReportStats(
		type: ReportType,
		user: ActiveUser,
		departmentId?: string,
	) {
		if (user.role === Role.MEMBER) {
			const scopeWhere = { type, createdById: user.id };
			const [total, inProgress, pending, resolved] = await Promise.all([
				this.prisma.report.count({ where: scopeWhere }),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: {
							in: [
								ReportStatus.ASSIGNED,
								ReportStatus.IN_PROGRESS,
							],
						},
					},
				}),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: ReportStatus.PENDING_APPROVAL,
					},
				}),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: ReportStatus.RESOLVED,
					},
				}),
			]);
			return { total, inProgress, pending, resolved };
		}

		if (user.role === Role.DEPARTMENT_HEAD) {
			const headedIds = await resolveHeadScopedDepartmentIds(
				this.prisma,
				user.id,
				departmentId,
			);
			const scopeWhere = {
				type,
				departmentId: { in: headedIds },
			};
			const [total, inProgress, pending, resolved] = await Promise.all([
				this.prisma.report.count({ where: scopeWhere }),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: {
							in: [
								ReportStatus.ASSIGNED,
								ReportStatus.IN_PROGRESS,
							],
						},
					},
				}),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: ReportStatus.PENDING_APPROVAL,
					},
				}),
				this.prisma.report.count({
					where: {
						...scopeWhere,
						status: ReportStatus.RESOLVED,
					},
				}),
			]);
			return { total, inProgress, pending, resolved };
		}

		if (user.role === Role.TECHNICIAN) {
			const dbUser = await this.prisma.user.findUnique({
				where: { id: user.id },
				select: { specialties: true },
			});
			const matchingCategories = getMatchingCategories(
				dbUser?.specialties ?? [],
			);

			const techScopeWhere: any = {
				type,
				OR: [
					{ assignedToId: user.id },
					{ createdById: user.id },
					...(type === ReportType.FAULT
						? [
								{
									assignedToId: null,
									status: ReportStatus.APPROVED,
									category: { in: matchingCategories },
								},
							]
						: []),
				],
			};

			const [total, assigned, inProgress, resolved] = await Promise.all([
				this.prisma.report.count({ where: techScopeWhere }),
				this.prisma.report.count({
					where: {
						type,
						OR: [
							{
								assignedToId: user.id,
								status: ReportStatus.ASSIGNED,
							},
							...(type === ReportType.FAULT
								? [
										{
											assignedToId: null,
											status: ReportStatus.APPROVED,
											category: {
												in: matchingCategories,
											},
										},
									]
								: []),
						],
					},
				}),
				this.prisma.report.count({
					where: {
						type,
						assignedToId: user.id,
						status: ReportStatus.IN_PROGRESS,
					},
				}),
				this.prisma.report.count({
					where: {
						type,
						assignedToId: user.id,
						status: ReportStatus.RESOLVED,
					},
				}),
			]);

			return { total, assigned, inProgress, resolved };
		}

		// Manager (global system stats)
		const now = new Date();
		const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

		// ponytail: Perform db-level aggregations and groupBy to avoid loading all reports into memory.
		const [
			total,
			pendingApproval,
			inAttention,
			resolved,
			escalated,
			statusGroups,
			priorityGroups,
			sedeGroups,
			recentResolvedReports,
		] = await Promise.all([
			this.prisma.report.count({ where: { type } }),
			this.prisma.report.count({
				where: { type, status: ReportStatus.PENDING_APPROVAL },
			}),
			this.prisma.report.count({
				where: {
					type,
					status: {
						in: [ReportStatus.ASSIGNED, ReportStatus.IN_PROGRESS],
					},
				},
			}),
			this.prisma.report.count({
				where: {
					type,
					status: {
						in: [ReportStatus.RESOLVED, ReportStatus.CLOSED],
					},
				},
			}),
			this.prisma.report.count({
				where: {
					type,
					status: {
						notIn: [
							ReportStatus.RESOLVED,
							ReportStatus.CLOSED,
							ReportStatus.CANCELLED,
							ReportStatus.REJECTED,
						],
					},
					slaDeadline: { lt: now },
				},
			}),
			this.prisma.report.groupBy({
				by: ['status'],
				where: { type },
				_count: { id: true },
			}),
			this.prisma.report.groupBy({
				by: ['priority'],
				where: { type },
				_count: { id: true },
			}),
			this.prisma.report.groupBy({
				by: ['sede'],
				where: { type },
				_count: { id: true },
			}),
			// Fetch only resolved/closed reports from the last 30 days to calculate average resolution time
			this.prisma.report.findMany({
				where: {
					type,
					status: {
						in: [ReportStatus.RESOLVED, ReportStatus.CLOSED],
					},
					updatedAt: { gte: thirtyDaysAgo },
				},
				select: {
					createdAt: true,
					updatedAt: true,
				},
			}),
		]);

		// Map grouped counts from Prisma arrays to standard records/objects
		const byStatus = statusGroups.reduce(
			(acc, curr) => ({ ...acc, [curr.status]: curr._count.id }),
			{},
		);
		const byPriority = priorityGroups.reduce(
			(acc, curr) => ({ ...acc, [curr.priority]: curr._count.id }),
			{},
		);
		const bySede = sedeGroups.reduce(
			(acc, curr) => ({ ...acc, [curr.sede]: curr._count.id }),
			{},
		);

		// Calculate average resolution time for the last 30 days
		let totalResolutionTime = 0;
		for (const r of recentResolvedReports) {
			totalResolutionTime +=
				r.updatedAt.getTime() - r.createdAt.getTime();
		}
		const avgResolutionTime =
			recentResolvedReports.length > 0
				? totalResolutionTime / recentResolvedReports.length
				: 0;

		return {
			total,
			pendingApproval,
			inAttention,
			escalated,
			resolved,
			byStatus,
			byPriority,
			bySede,
			avgResolutionTime, // in milliseconds (last 30 days only)
		};
	}

	async findAll(filters: ReportFiltersDto, user: ActiveUser) {
		const { page = 1, limit = 10 } = filters;
		const skip = (page - 1) * limit;

		this.resolvePeriod(filters);
		const where = await this.buildReportWhere(filters, user);

		const [data, total] = await this.prisma.$transaction([
			this.prisma.report.findMany({
				where,
				skip,
				take: limit,
				include: {
					createdBy: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
						},
					},
					department: {
						select: { id: true, name: true },
					},
					assignedTo: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
						},
					},
				},
				orderBy: { createdAt: 'desc' },
			}),
			this.prisma.report.count({ where }),
		]);

		return {
			data,
			meta: {
				total,
				page,
				lastPage: Math.ceil(total / limit),
				hasNextPage: page < Math.ceil(total / limit),
				hasPreviousPage: page > 1,
			},
		};
	}

	async exportToExcel(filters: ReportFiltersDto, user: ActiveUser) {
		if (!filters.period && !filters.startDate && !filters.endDate) {
			throw new BadRequestException(
				'Debes especificar un periodo (period) o un rango de fechas (startDate/endDate) para exportar',
			);
		}

		this.resolvePeriod(filters);
		const where = await this.buildReportWhere(filters, user);

		const reports = await this.prisma.report.findMany({
			where,
			include: {
				createdBy: { select: { id: true, name: true } },
				department: { select: { id: true, name: true } },
				assignedTo: { select: { id: true, name: true } },
			},
			orderBy: { createdAt: 'desc' },
		});

		const workbook = new ExcelJS.Workbook();
		const worksheet = workbook.addWorksheet('Reportes');

		worksheet.columns = [
			{ header: 'ID', key: 'id', width: 12 },
			{ header: 'Tipo', key: 'type', width: 20 },
			{ header: 'Categoría', key: 'category', width: 20 },
			{ header: 'Asunto', key: 'subject', width: 25 },
			{ header: 'Sede', key: 'sede', width: 22 },
			{ header: 'Ubicación', key: 'location', width: 30 },
			{ header: 'Descripción', key: 'description', width: 40 },
			{ header: 'Estado', key: 'status', width: 18 },
			{ header: 'Prioridad', key: 'priority', width: 12 },
			{ header: 'Impacto', key: 'impact', width: 10 },
			{ header: 'Creador', key: 'creator', width: 25 },
			{ header: 'Departamento', key: 'department', width: 25 },
			{
				header: 'Técnico Asignado',
				key: 'technician',
				width: 25,
			},
			{ header: 'Fecha Creación', key: 'createdAt', width: 18 },
			{ header: 'Fecha Límite SLA', key: 'sla', width: 18 },
		];

		worksheet.getRow(1).font = { bold: true };

		worksheet.addRows(
			reports.map((r) => ({
				id: r.id.slice(0, 8),
				type: r.type,
				category: r.category,
				subject: r.subject,
				sede: r.sede,
				location: r.location,
				description: r.description,
				status: r.status,
				priority: r.priority,
				impact: r.impact,
				creator: r.createdBy?.name ?? '',
				department: r.department?.name ?? '',
				technician: r.assignedTo?.name ?? '',
				createdAt: this.formatDate(r.createdAt),
				sla: r.slaDeadline ? this.formatDate(r.slaDeadline) : '',
			})),
		);

		const buffer = await workbook.xlsx.writeBuffer();
		return Buffer.from(buffer);
	}

	private async buildReportWhere(
		filters: ReportFiltersDto,
		user: ActiveUser,
	) {
		const {
			search,
			type,
			status,
			priority,
			impact,
			category,
			sede,
			departmentId,
			assignedToId,
			createdById,
			startDate,
			endDate,
		} = filters;

		const conditions: any[] = [];

		if (search) {
			conditions.push({
				OR: [
					{ subject: { contains: search, mode: 'insensitive' } },
					{ location: { contains: search, mode: 'insensitive' } },
					{
						createdBy: {
							name: { contains: search, mode: 'insensitive' },
						},
					},
					{
						assignedTo: {
							name: { contains: search, mode: 'insensitive' },
						},
					},
					{
						department: {
							name: { contains: search, mode: 'insensitive' },
						},
					},
				],
			});
		}

		if (type) conditions.push({ type });
		if (status) {
			conditions.push({
				status: Array.isArray(status) ? { in: status } : status,
			});
		}
		if (priority) conditions.push({ priority });
		if (impact) conditions.push({ impact });
		if (category) conditions.push({ category });
		if (sede) conditions.push({ sede });
		if (departmentId && user.role !== Role.DEPARTMENT_HEAD) {
			conditions.push({ departmentId });
		}
		if (assignedToId) conditions.push({ assignedToId });
		if (createdById) conditions.push({ createdById });

		if (startDate || endDate) {
			const dateFilter: any = {};
			if (startDate) {
				dateFilter.gte = new Date(startDate);
			}
			if (endDate) {
				const date = new Date(endDate);
				if (endDate.length === 10 && !isNaN(date.getTime())) {
					date.setUTCHours(23, 59, 59, 999);
				}
				dateFilter.lte = date;
			}
			conditions.push({ createdAt: dateFilter });
		}

		switch (user.role) {
			case Role.MEMBER:
				conditions.push({ createdById: user.id });
				break;

			case Role.DEPARTMENT_HEAD: {
				const headedIds = await resolveHeadScopedDepartmentIds(
					this.prisma,
					user.id,
					departmentId,
				);
				conditions.push({
					departmentId: { in: headedIds },
				});
				break;
			}

			case Role.TECHNICIAN: {
				const dbUser = await this.prisma.user.findUnique({
					where: { id: user.id },
					select: { specialties: true },
				});
				const matchingCategories = getMatchingCategories(
					dbUser?.specialties ?? [],
				);

				conditions.push({
					OR: [
						{ assignedToId: user.id },
						{ createdById: user.id },
						{
							assignedToId: null,
							status: ReportStatus.APPROVED,
							type: ReportType.FAULT,
							category: { in: matchingCategories },
						},
					],
				});
				break;
			}

			case Role.MANAGER:
				break;
		}

		return conditions.length > 0 ? { AND: conditions } : {};
	}

	private resolvePeriod(filters: ReportFiltersDto): void {
		if (!filters.period) return;

		const now = new Date();
		let start: Date;

		switch (filters.period) {
			case '7d':
				start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
				break;
			case '1m':
				start = new Date(now);
				start.setMonth(start.getMonth() - 1);
				break;
			case '6m':
				start = new Date(now);
				start.setMonth(start.getMonth() - 6);
				break;
			case '1y':
				start = new Date(now);
				start.setFullYear(start.getFullYear() - 1);
				break;
		}

		filters.startDate = start!.toISOString();
		filters.endDate = now.toISOString();
	}

	private formatDate(date: Date): string {
		const d = new Date(date);
		const dd = String(d.getDate()).padStart(2, '0');
		const mm = String(d.getMonth() + 1).padStart(2, '0');
		const yyyy = d.getFullYear();
		const hh = String(d.getHours()).padStart(2, '0');
		const min = String(d.getMinutes()).padStart(2, '0');
		return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
	}

	async findOne(id: string, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
			include: {
				createdBy: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						avatar: true,
					},
				},
				department: {
					select: { id: true, name: true },
				},
				assignedTo: {
					select: {
						id: true,
						name: true,
						email: true,
						avatar: true,
					},
				},
				statusHistory: {
					include: {
						changedBy: {
							select: {
								id: true,
								name: true,
								email: true,
								role: true,
								avatar: true,
							},
						},
					},
					orderBy: { createdAt: 'asc' },
				},
				workLogs:
					user.role === Role.MANAGER || user.role === Role.TECHNICIAN
						? {
								select: {
									id: true,
									comment: true,
									createdAt: true,
									technician: {
										select: {
											id: true,
											name: true,
											avatar: true,
										},
									},
								},
								orderBy: { createdAt: 'desc' },
							}
						: undefined,
			},
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		// Check permissions based on user role
		let hasAccess = false;

		switch (user.role) {
			case Role.MANAGER:
				hasAccess = true;
				break;

			case Role.MEMBER:
				hasAccess = report.createdById === user.id;
				break;

			case Role.DEPARTMENT_HEAD: {
				const headedIds = await getHeadedDepartmentIds(
					this.prisma,
					user.id,
				);
				hasAccess =
					!!report.departmentId &&
					headedIds.includes(report.departmentId);
				break;
			}

			case Role.TECHNICIAN: {
				if (
					report.assignedToId === user.id ||
					report.createdById === user.id
				) {
					hasAccess = true;
					break;
				}

				const dbUser = await this.prisma.user.findUnique({
					where: { id: user.id },
					select: { specialties: true },
				});
				const matchingCategories = getMatchingCategories(
					dbUser?.specialties ?? [],
				);

				hasAccess =
					report.type === ReportType.FAULT &&
					matchingCategories.includes(report.category);
				break;
			}
		}

		if (!hasAccess) {
			throw new ForbiddenException(
				'No tiene permisos para ver este reporte.',
			);
		}

		return report;
	}

	async approve(id: string, dto: ApproveReportDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.PENDING_APPROVAL) {
			throw new BadRequestException(
				'El reporte no está en estado pendiente de aprobación.',
			);
		}

		if (user.role !== Role.DEPARTMENT_HEAD && user.role !== Role.MANAGER) {
			throw new ForbiddenException(
				'No tienes permisos para aprobar este reporte.',
			);
		}

		if (user.role === Role.DEPARTMENT_HEAD) {
			await this.ensureHeadOwnsReportDepartment(
				user.id,
				report.departmentId,
			);
		}

		// ponytail: Perform update inside transaction to guarantee consistency with ReportStatusHistory.
		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.APPROVED },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.APPROVED,
					comment: dto.comment || 'Reporte aprobado.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async reject(id: string, dto: RejectReportDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (
			report.status === ReportStatus.PENDING_APPROVAL ||
			report.status === ReportStatus.APPROVED
		) {
			if (
				user.role !== Role.DEPARTMENT_HEAD &&
				user.role !== Role.MANAGER
			) {
				throw new ForbiddenException(
					'No tienes permisos para rechazar este reporte.',
				);
			}
			if (user.role === Role.DEPARTMENT_HEAD) {
				await this.ensureHeadOwnsReportDepartment(
					user.id,
					report.departmentId,
				);
			}
		} else {
			throw new BadRequestException(
				'El reporte no se puede rechazar en su estado actual.',
			);
		}

		// ponytail: Perform update inside transaction to guarantee consistency with ReportStatusHistory.
		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.REJECTED },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.REJECTED,
					comment: dto.comment,
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async addWorkLog(
		reportId: string,
		dto: CreateWorkLogDto,
		user: ActiveUser,
	) {
		const report = await this.prisma.report.findUnique({
			where: { id: reportId },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (
			report.status !== ReportStatus.ASSIGNED &&
			report.status !== ReportStatus.IN_PROGRESS
		) {
			throw new BadRequestException(
				'El reporte no se puede modificar en su estado actual.',
			);
		}

		if (report.assignedToId !== user.id) {
			throw new ForbiddenException(
				'No tienes permisos para agregar un registro de trabajo a este reporte.',
			);
		}

		await this.prisma.workLog.create({
			data: {
				comment: dto.comment,
				reportId,
				technicianId: user.id,
			},
		});

		if (dto.requiresManagerAttention) {
			if (dto.requiresManagerAttention) {
				const shortId = report.id.slice(0, 8).toUpperCase();
				await this.notificationsService.createAndSendToRole(
					Role.MANAGER,
					`Nuevo comentario en el reporte #${shortId}: ${dto.comment}`,
					report.id,
				);
			}
		}

		return { success: true };
	}

	async assign(id: string, dto: AssignReportDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.APPROVED) {
			throw new BadRequestException(
				'El reporte debe estar aprobado para poder asignarse.',
			);
		}

		const technician = await this.prisma.user.findUnique({
			where: { id: dto.assignedToId },
		});

		if (!technician || technician.role !== Role.TECHNICIAN) {
			throw new BadRequestException(
				'El usuario asignado debe ser un técnico válido.',
			);
		}

		await this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: {
					status: ReportStatus.ASSIGNED,
					assignedToId: dto.assignedToId,
				},
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.ASSIGNED,
					comment: dto.comment || 'Reporte asignado a un técnico.',
					reportId: id,
					changedById: user.id,
				},
			});
		});

		await this.notificationsService.createAndSend(
			dto.assignedToId,
			'¡Se te ha asignado un nuevo reporte!',
			report.id,
		);

		return { success: true };
	}

	async reassign(id: string, dto: AssignReportDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (
			report.status !== ReportStatus.APPROVED &&
			report.status !== ReportStatus.ASSIGNED &&
			report.status !== ReportStatus.IN_PROGRESS
		) {
			throw new BadRequestException(
				'El reporte no se puede reasignar en su estado actual.',
			);
		}

		const technician = await this.prisma.user.findUnique({
			where: { id: dto.assignedToId },
		});

		if (!technician || technician.role !== Role.TECHNICIAN) {
			throw new BadRequestException(
				'El usuario asignado debe ser un técnico válido.',
			);
		}

		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: {
					status: ReportStatus.ASSIGNED,
					assignedToId: dto.assignedToId,
				},
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.ASSIGNED,
					comment:
						dto.comment || 'Reporte reasignado a otro técnico.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async start(id: string, dto: StatusCommentDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.ASSIGNED) {
			throw new BadRequestException(
				'El reporte debe estar en estado ASIGNADO para iniciar el trabajo.',
			);
		}

		if (user.role !== Role.MANAGER && report.assignedToId !== user.id) {
			throw new ForbiddenException(
				'No tienes permisos para iniciar el trabajo en este reporte.',
			);
		}

		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.IN_PROGRESS },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.IN_PROGRESS,
					comment: dto.comment || 'Mantenimiento iniciado.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async resolve(id: string, dto: StatusCommentDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.IN_PROGRESS) {
			throw new BadRequestException(
				'El reporte debe estar en estado EN PROGRESO para marcarlo como resuelto.',
			);
		}

		if (user.role !== Role.MANAGER && report.assignedToId !== user.id) {
			throw new ForbiddenException(
				'No tienes permisos para marcar este reporte como resuelto.',
			);
		}

		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.RESOLVED },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.RESOLVED,
					comment: dto.comment || 'Reporte resuelto por el técnico.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async close(id: string, dto: StatusCommentDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.RESOLVED) {
			throw new BadRequestException(
				'El reporte debe estar en estado RESUELTO para poder cerrarse.',
			);
		}

		if (user.role !== Role.MANAGER) {
			throw new ForbiddenException(
				'No tienes permisos para cerrar este reporte.',
			);
		}

		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.CLOSED },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.CLOSED,
					comment: dto.comment || 'Reporte verificado y cerrado.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async reopen(id: string, dto: ReopenReportDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (report.status !== ReportStatus.RESOLVED) {
			throw new BadRequestException(
				'El reporte debe estar en estado RESUELTO para poder reabrirse.',
			);
		}

		if (user.role !== Role.MANAGER) {
			throw new ForbiddenException(
				'No tienes permisos para reabrir este reporte.',
			);
		}

		const comment = dto?.comment?.trim();
		if (!comment || comment.length < 5 || comment.length > 500) {
			throw new BadRequestException(
				'El motivo de la reapertura es obligatorio y debe tener entre 5 y 500 caracteres.',
			);
		}

		await this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.IN_PROGRESS },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.IN_PROGRESS,
					comment,
					reportId: id,
					changedById: user.id,
				},
			});
		});

		if (report.assignedToId) {
			const shortId = report.id.slice(0, 8).toUpperCase();
			await this.notificationsService.createAndSend(
				report.assignedToId,
				`El reporte #${shortId} fue reabierto: ${comment}`,
				report.id,
			);
		}

		return { success: true };
	}

	async cancel(id: string, dto: StatusCommentDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (
			report.status !== ReportStatus.PENDING_APPROVAL &&
			report.status !== ReportStatus.APPROVED
		) {
			throw new BadRequestException(
				'El reporte no se puede cancelar en su estado actual.',
			);
		}

		if (user.role !== Role.MANAGER) {
			if (report.createdById !== user.id) {
				throw new ForbiddenException(
					'No tienes permisos para cancelar este reporte.',
				);
			}

			if (report.status !== ReportStatus.PENDING_APPROVAL) {
				throw new BadRequestException(
					'El creador solo puede cancelar el reporte si está en estado pendiente de aprobación.',
				);
			}
		}

		return this.prisma.$transaction(async (tx) => {
			await tx.report.update({
				where: { id },
				data: { status: ReportStatus.CANCELLED },
			});

			await tx.reportStatusHistory.create({
				data: {
					status: ReportStatus.CANCELLED,
					comment: dto.comment || 'Reporte cancelado.',
					reportId: id,
					changedById: user.id,
				},
			});

			return { success: true };
		});
	}

	async updatePriority(id: string, dto: UpdatePriorityDto, user: ActiveUser) {
		const report = await this.prisma.report.findUnique({
			where: { id },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (user.role !== Role.MANAGER) {
			throw new ForbiddenException(
				'No tienes permisos para cambiar la prioridad de este reporte.',
			);
		}

		const updatedReport = await this.prisma.report.update({
			where: { id },
			data: { priority: dto.priority },
		});

		return updatedReport;
	}

	async remove(id: string) {
		const report = await this.prisma.report.findUnique({
			where: { id },
			select: { id: true, status: true, evidenceUrls: true },
		});

		if (!report) {
			throw new NotFoundException('Reporte no encontrado');
		}

		if (
			report.status !== ReportStatus.CANCELLED &&
			report.status !== ReportStatus.CLOSED &&
			report.status !== ReportStatus.REJECTED
		) {
			throw new BadRequestException(
				'Solo se pueden eliminar reportes en estado CANCELADO o CERRADO.',
			);
		}

		const evidenceUrls = report.evidenceUrls;

		await this.prisma.$transaction([
			this.prisma.reportStatusHistory.deleteMany({
				where: { reportId: id },
			}),
			this.prisma.workLog.deleteMany({ where: { reportId: id } }),
			this.prisma.notification.deleteMany({ where: { reportId: id } }),
			this.prisma.report.delete({ where: { id } }),
		]);

		await this.deleteEvidenceFiles(evidenceUrls);

		return { success: true };
	}

	private async deleteEvidenceFiles(evidenceUrls: string[]) {
		const uploadsDir = path.join(process.cwd(), 'uploads', 'files');

		await Promise.all(
			evidenceUrls.map(async (url) => {
				const filename = url.split('/uploads/files/').pop();
				if (!filename) return;

				try {
					await unlink(path.join(uploadsDir, filename));
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
						console.error(
							`No se pudo eliminar el archivo ${filename}:`,
							error,
						);
					}
				}
			}),
		);
	}

	private async ensureHeadOwnsReportDepartment(
		headUserId: string,
		reportDepartmentId: string | null,
	) {
		const headedIds = await getHeadedDepartmentIds(this.prisma, headUserId);
		if (!reportDepartmentId || !headedIds.includes(reportDepartmentId)) {
			throw new ForbiddenException(
				'No tienes permisos sobre los reportes de otros departamentos.',
			);
		}
	}
}
