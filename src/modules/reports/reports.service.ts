import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { PrismaService } from '@/prisma/prisma.service';
import {
	ReportStatus,
	ReportType,
	Role,
	Priority,
	ImpactLevel,
	FaultType,
	TechnicianSpecialty,
} from '@prisma/client';
import { ReportFiltersDto } from './dto/report-filters.dto';

@Injectable()
export class ReportsService {
	constructor(private prisma: PrismaService) {}

	async create(
		dto: CreateReportDto,
		creator: { id: string; role: Role; departmentId?: string | null },
	) {
		if (!creator) {
			throw new NotFoundException('Usuario creador no encontrado.');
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
		else if (!creator.departmentId) {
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
				where: { id: creator.departmentId },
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
					subcategory: dto.subcategory,
					sede: dto.sede,
					location: dto.location,
					description: dto.description,
					evidenceUrls: dto.evidenceUrls || [],
					impact: dto.impact || ImpactLevel.LOW,
					priority: finalPriority,
					faultType:
						dto.type === ReportType.FAULT ? dto.faultType : null,
					serviceType:
						dto.type === ReportType.SERVICE_REQUEST
							? dto.serviceType
							: null,
					status: initialStatus,
					slaDeadline,
					createdById: creator.id,
					departmentId: creator.departmentId,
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

			return report;
		});
	}

	async findAll(
		filters: ReportFiltersDto,
		user: { id: string; role: Role; departmentId?: string | null },
	) {
		const {
			page = 1,
			limit = 10,
			search,
			type,
			status,
			priority,
			impact,
			faultType,
			serviceType,
			sede,
			departmentId,
			assignedToId,
			createdById,
		} = filters;
		const skip = (page - 1) * limit;

		const conditions: any[] = [];

		if (search) {
			// ponytail: contains search relies on database sequential/index scan on text fields. Upgrade to full-text search (tsvector/trgm) if table grows to millions of rows.
			conditions.push({
				OR: [
					{ description: { contains: search, mode: 'insensitive' } },
					{ subcategory: { contains: search, mode: 'insensitive' } },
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
		if (status) conditions.push({ status });
		if (priority) conditions.push({ priority });
		if (impact) conditions.push({ impact });
		if (faultType) conditions.push({ faultType });
		if (serviceType) conditions.push({ serviceType });
		if (sede) conditions.push({ sede });
		if (departmentId) conditions.push({ departmentId });
		if (assignedToId) conditions.push({ assignedToId });
		if (createdById) conditions.push({ createdById });

		// Apply Role-based visibility restrictions
		switch (user.role) {
			case Role.MEMBER:
				// Un Miembro SOLO ve los reportes que él mismo creó
				conditions.push({ createdById: user.id });
				break;

			case Role.DEPARTMENT_HEAD:
				// Un Jefe de Depto. SOLO ve reportes de su propio departamento
				conditions.push({
					departmentId: user.departmentId || 'non-existent-id',
				});
				break;

			case Role.TECHNICIAN: {
				// Un Técnico ve las tareas que tiene asignadas o reportes sin asignar de su especialidad (con status APPROVED)
				const dbUser = await this.prisma.user.findUnique({
					where: { id: user.id },
					select: { specialty: true },
				});
				const specialty = dbUser?.specialty;

				let matchingFaultTypes: FaultType[] = [];
				if (specialty) {
					if (specialty === TechnicianSpecialty.ELECTRICAL) matchingFaultTypes = [FaultType.ELECTRICAL];
					else if (specialty === TechnicianSpecialty.PLUMBING) matchingFaultTypes = [FaultType.PLUMBING];
					else if (specialty === TechnicianSpecialty.HVAC) matchingFaultTypes = [FaultType.AC];
					else if (specialty === TechnicianSpecialty.COMPUTER) matchingFaultTypes = [FaultType.COMPUTER];
					else if (specialty === TechnicianSpecialty.GENERAL) {
						matchingFaultTypes = [
							FaultType.ELECTRICAL,
							FaultType.PLUMBING,
							FaultType.AC,
							FaultType.COMPUTER,
							FaultType.FURNITURE,
							FaultType.OTHER,
						];
					}
				}

				conditions.push({
					OR: [
						{ assignedToId: user.id },
						{
							assignedToId: null,
							status: ReportStatus.APPROVED,
							faultType: { in: matchingFaultTypes },
						},
					],
				});
				break;
			}

			case Role.MANAGER:
				// El Manager tiene control total global. No añadimos restricciones forzadas.
				// Si el frontend envía un depto específico para filtrar la lista de control, eso ya se maneja arriba.
				break;
		}

		const where = conditions.length > 0 ? { AND: conditions } : {};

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

	async findOne(
		id: string,
		user: { id: string; role: Role; departmentId?: string | null },
	) {
		const report = await this.prisma.report.findUnique({
			where: { id },
			include: {
				createdBy: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						avatarId: true,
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
						avatarId: true,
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
								avatarId: true,
							},
						},
					},
					orderBy: { createdAt: 'asc' },
				},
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

			case Role.DEPARTMENT_HEAD:
				hasAccess =
					!!user.departmentId &&
					report.departmentId === user.departmentId;
				break;

			case Role.TECHNICIAN: {
				if (report.assignedToId === user.id) {
					hasAccess = true;
					break;
				}

				const dbUser = await this.prisma.user.findUnique({
					where: { id: user.id },
					select: { specialty: true },
				});
				const specialty = dbUser?.specialty;

				let matchingFaultTypes: FaultType[] = [];
				if (specialty) {
					if (specialty === TechnicianSpecialty.ELECTRICAL) matchingFaultTypes = [FaultType.ELECTRICAL];
					else if (specialty === TechnicianSpecialty.PLUMBING) matchingFaultTypes = [FaultType.PLUMBING];
					else if (specialty === TechnicianSpecialty.HVAC) matchingFaultTypes = [FaultType.AC];
					else if (specialty === TechnicianSpecialty.COMPUTER) matchingFaultTypes = [FaultType.COMPUTER];
					else if (specialty === TechnicianSpecialty.GENERAL) {
						matchingFaultTypes = [
							FaultType.ELECTRICAL,
							FaultType.PLUMBING,
							FaultType.AC,
							FaultType.COMPUTER,
							FaultType.FURNITURE,
							FaultType.OTHER,
						];
					}
				}

				hasAccess =
					!!report.faultType &&
					matchingFaultTypes.includes(report.faultType);
				break;
			}
		}

		if (!hasAccess) {
			throw new ForbiddenException('No tiene permisos para ver este reporte.');
		}

		return report;
	}

	update(id: string, updateReportDto: UpdateReportDto) {
		return `This action updates a #${id} report`;
	}

	remove(id: string) {
		return `This action removes a #${id} report`;
	}
}
