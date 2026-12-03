import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReportStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class SlaService {
	private readonly logger = new Logger(SlaService.name);
	private isRunning = false;

	constructor(private readonly prisma: PrismaService) {}

	/**
	 * Runs every 60 minutes from 8:00 AM to 5:00 PM, Monday through Friday.
	 * Batch-escalates expired PENDING_APPROVAL reports to APPROVED and logs
	 * system-triggered transitions in ReportStatusHistory.
	 */
	@Cron('0 8-17 * * 1-5')
	async escalateExpiredReports(): Promise<number> {
		if (this.isRunning) {
			this.logger.warn(
				'SLA escalation skipped: previous run still in progress.',
			);
			return 0;
		}

		this.isRunning = true;
		try {
			const now = new Date();

			const escalatedCount = await this.prisma.$transaction(
				async (tx) => {
					const escalatedReports =
						await tx.report.updateManyAndReturn({
							where: {
								status: ReportStatus.PENDING_APPROVAL,
								slaDeadline: { lte: now },
							},
							data: {
								status: ReportStatus.APPROVED,
							},
							select: {
								id: true,
							},
						});

					if (escalatedReports.length === 0) {
						return 0;
					}

					await tx.reportStatusHistory.createMany({
						data: escalatedReports.map((report) => ({
							status: ReportStatus.APPROVED,
							comment:
								'Escalado automáticamente por vencimiento de SLA (24 horas sin respuesta del Jefe de Departamento).',
							reportId: report.id,
							changedById: null,
						})),
					});

					return escalatedReports.length;
				},
			);

			if (escalatedCount > 0) {
				this.logger.log(
					`SLA escalation completed: ${escalatedCount} report(s) escalated to APPROVED.`,
				);
			}

			return escalatedCount;
		} catch (error) {
			this.logger.error(
				`Error during SLA escalation: ${error instanceof Error ? error.message : String(error)}`,
			);
			throw error;
		} finally {
			this.isRunning = false;
		}
	}
}
