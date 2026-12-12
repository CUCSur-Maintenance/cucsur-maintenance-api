import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ReportStatus, Role } from '@prisma/client';
import {
	NotFoundException,
	BadRequestException,
	ForbiddenException,
} from '@nestjs/common';
import { ActiveUser } from '@/interface/active-user.interface';
import { unlink } from 'fs/promises';

import { NotificationsService } from '../notifications/notifications.service';

jest.mock('fs/promises', () => ({
	unlink: jest.fn(),
}));

jest.mock('jose', () => ({
	jwtVerify: jest.fn(),
}));

describe('ReportsService Transitions', () => {
	let service: ReportsService;
	let prisma: any;

	const mockNotificationsService = {
		create: jest.fn(),
		createAndSend: jest.fn(),
		createAndSendToRole: jest.fn(),
		notifyRole: jest.fn(),
		notifyDepartment: jest.fn(),
	};

	const mockPrisma = {
		report: {
			findUnique: jest.fn(),
			update: jest.fn(),
			delete: jest.fn(),
		},
		department: {
			findMany: jest.fn(),
			findUnique: jest.fn(),
		},
		reportStatusHistory: {
			create: jest.fn(),
			deleteMany: jest.fn(),
		},
		workLog: {
			deleteMany: jest.fn(),
		},
		notification: {
			deleteMany: jest.fn(),
		},
		$transaction: jest.fn((cb: any) => {
			if (typeof cb === 'function') return cb(mockPrisma);
			return Promise.resolve(cb);
		}),
	};

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ReportsService,
				{
					provide: PrismaService,
					useValue: mockPrisma,
				},
				{
					provide: NotificationsService,
					useValue: mockNotificationsService,
				},
			],
		}).compile();

		service = module.get<ReportsService>(ReportsService);
		prisma = module.get<PrismaService>(PrismaService);

		jest.clearAllMocks();
	});

	const dummyReport = {
		id: 'report-id-1',
		status: ReportStatus.PENDING_APPROVAL,
		departmentId: 'dept-id-1',
		createdById: 'user-id-1',
		sede: 'CUCSUR_AUTLAN',
		location: 'Aula 101',
		description: 'Falla',
	};

	describe('approve', () => {
		it('should throw NotFoundException if report does not exist', async () => {
			prisma.report.findUnique.mockResolvedValue(null);

			await expect(
				service.approve('non-existent', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'dept-id-1',
				} as ActiveUser),
			).rejects.toThrow(NotFoundException);
		});

		it('should throw BadRequestException if report status is not PENDING_APPROVAL', async () => {
			prisma.report.findUnique.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.APPROVED,
			});

			await expect(
				service.approve('report-id-1', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'dept-id-1',
				} as ActiveUser),
			).rejects.toThrow(BadRequestException);
		});

		it('should throw ForbiddenException if user role is not authorized to approve', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);

			await expect(
				service.approve('report-id-1', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.MEMBER,
					departmentId: 'dept-id-1',
				} as ActiveUser),
			).rejects.toThrow(ForbiddenException);
		});

		it('should throw ForbiddenException if user does not head the report department', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);
			prisma.department.findMany.mockResolvedValue([
				{ id: 'different-dept' },
			]);

			await expect(
				service.approve('report-id-1', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'different-dept',
				} as ActiveUser),
			).rejects.toThrow(ForbiddenException);
		});

		it('should update status and create status history on successful approval across any headed department', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);
			prisma.department.findMany.mockResolvedValue([
				{ id: 'other-dept' },
				{ id: 'dept-id-1' },
			]);
			prisma.report.update.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.APPROVED,
			});

			const result = await service.approve(
				'report-id-1',
				{ comment: 'Aprobado correctamente' },
				{
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'other-dept',
				} as ActiveUser,
			);

			expect(prisma.report.update).toHaveBeenCalledWith({
				where: { id: 'report-id-1' },
				data: { status: ReportStatus.APPROVED },
			});
			expect(prisma.reportStatusHistory.create).toHaveBeenCalledWith({
				data: {
					status: ReportStatus.APPROVED,
					comment: 'Aprobado correctamente',
					reportId: 'report-id-1',
					changedById: 'user-1',
				},
			});
			expect(result).toEqual({ success: true });
		});
	});

	describe('reject', () => {
		it('should throw NotFoundException if report does not exist', async () => {
			prisma.report.findUnique.mockResolvedValue(null);

			await expect(
				service.reject('non-existent', { comment: 'motivo' }, {
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'dept-id-1',
				} as ActiveUser),
			).rejects.toThrow(NotFoundException);
		});

		it('should reject pending approval report if user is department head of the report department', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);
			prisma.department.findMany.mockResolvedValue([
				{ id: 'dept-id-1' },
			]);
			prisma.report.update.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.REJECTED,
			});

			const result = await service.reject(
				'report-id-1',
				{ comment: 'Rechazado por jefe' },
				{
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'dept-id-1',
				} as ActiveUser,
			);

			expect(prisma.report.update).toHaveBeenCalledWith({
				where: { id: 'report-id-1' },
				data: { status: ReportStatus.REJECTED },
			});
			expect(prisma.reportStatusHistory.create).toHaveBeenCalledWith({
				data: {
					status: ReportStatus.REJECTED,
					comment: 'Rechazado por jefe',
					reportId: 'report-id-1',
					changedById: 'user-1',
				},
			});
			expect(result).toEqual({ success: true });
		});

		it('should throw ForbiddenException if rejecting pending report as unauthorized role', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);

			await expect(
				service.reject(
					'report-id-1',
					{ comment: 'Rechazado por jefe' },
					{
						id: 'user-1',
						role: Role.MEMBER,
						departmentId: 'dept-id-1',
					} as ActiveUser,
				),
			).rejects.toThrow(ForbiddenException);
		});

		it('should reject approved report if user is manager', async () => {
			const approvedReport = {
				...dummyReport,
				status: ReportStatus.APPROVED,
			};
			prisma.report.findUnique.mockResolvedValue(approvedReport);
			prisma.report.update.mockResolvedValue({
				...approvedReport,
				status: ReportStatus.REJECTED,
			});

			const result = await service.reject(
				'report-id-1',
				{ comment: 'Rechazado por manager' },
				{
					id: 'user-manager',
					role: Role.MANAGER,
				} as ActiveUser,
			);

			expect(prisma.report.update).toHaveBeenCalledWith({
				where: { id: 'report-id-1' },
				data: { status: ReportStatus.REJECTED },
			});
			expect(prisma.reportStatusHistory.create).toHaveBeenCalledWith({
				data: {
					status: ReportStatus.REJECTED,
					comment: 'Rechazado por manager',
					reportId: 'report-id-1',
					changedById: 'user-manager',
				},
			});
			expect(result).toEqual({ success: true });
		});

		it('should throw ForbiddenException if rejecting approved report as department head of different department', async () => {
			prisma.report.findUnique.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.APPROVED,
			});
			prisma.department.findMany.mockResolvedValue([
				{ id: 'different-dept' },
			]);

			await expect(
				service.reject(
					'report-id-1',
					{ comment: 'Rechazado por jefe' },
					{
						id: 'user-1',
						role: Role.DEPARTMENT_HEAD,
						departmentId: 'different-dept',
					} as ActiveUser,
				),
			).rejects.toThrow(ForbiddenException);
		});

		it('should throw BadRequestException if report is in a status that cannot be rejected', async () => {
			prisma.report.findUnique.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.IN_PROGRESS,
			});

			await expect(
				service.reject(
					'report-id-1',
					{ comment: 'Rechazado por jefe' },
					{
						id: 'user-1',
						role: Role.MANAGER,
					} as ActiveUser,
				),
			).rejects.toThrow(BadRequestException);
		});
	});

	describe('remove', () => {
		it('should throw NotFoundException if report does not exist', async () => {
			prisma.report.findUnique.mockResolvedValue(null);

			await expect(service.remove('non-existent')).rejects.toThrow(
				NotFoundException,
			);
		});

		it('should throw BadRequestException if status is not CANCELLED or CLOSED', async () => {
			prisma.report.findUnique.mockResolvedValue({
				id: 'report-id-1',
				status: ReportStatus.IN_PROGRESS,
				evidenceUrls: [],
			});

			await expect(service.remove('report-id-1')).rejects.toThrow(
				BadRequestException,
			);
		});

		it('should delete related records, the report and its evidence files', async () => {
			prisma.report.findUnique.mockResolvedValue({
				id: 'report-id-1',
				status: ReportStatus.CLOSED,
				evidenceUrls: [
					'http://localhost:4000/uploads/files/evidence-1.jpg',
				],
			});
			prisma.reportStatusHistory.deleteMany.mockResolvedValue({});
			prisma.workLog.deleteMany.mockResolvedValue({});
			prisma.notification.deleteMany.mockResolvedValue({});
			prisma.report.delete.mockResolvedValue({});
			const unlinkMock = unlink as jest.Mock;
			unlinkMock.mockResolvedValue(undefined);

			const result = await service.remove('report-id-1');

			expect(prisma.reportStatusHistory.deleteMany).toHaveBeenCalledWith({
				where: { reportId: 'report-id-1' },
			});
			expect(prisma.workLog.deleteMany).toHaveBeenCalledWith({
				where: { reportId: 'report-id-1' },
			});
			expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
				where: { reportId: 'report-id-1' },
			});
			expect(prisma.report.delete).toHaveBeenCalledWith({
				where: { id: 'report-id-1' },
			});
			expect(unlinkMock).toHaveBeenCalledWith(
				expect.stringContaining('evidence-1.jpg'),
			);
			expect(result).toEqual({ success: true });
		});
	});

	describe('reopen', () => {
		const resolvedReport = {
			...dummyReport,
			status: ReportStatus.RESOLVED,
			assignedToId: 'tech-id-1',
		};

		it('should throw NotFoundException if report does not exist', async () => {
			prisma.report.findUnique.mockResolvedValue(null);

			await expect(
				service.reopen(
					'non-existent',
					{ comment: 'El problema persiste en el equipo.' },
					{ id: 'manager-1', role: Role.MANAGER } as ActiveUser,
				),
			).rejects.toThrow(NotFoundException);
		});

		it('should throw BadRequestException if report status is not RESOLVED', async () => {
			prisma.report.findUnique.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.IN_PROGRESS,
			});

			await expect(
				service.reopen(
					'report-id-1',
					{ comment: 'El problema persiste en el equipo.' },
					{ id: 'manager-1', role: Role.MANAGER } as ActiveUser,
				),
			).rejects.toThrow(BadRequestException);
		});

		it('should throw ForbiddenException if user is not MANAGER', async () => {
			prisma.report.findUnique.mockResolvedValue(resolvedReport);

			await expect(
				service.reopen(
					'report-id-1',
					{ comment: 'El problema persiste en el equipo.' },
					{ id: 'tech-id-1', role: Role.TECHNICIAN } as ActiveUser,
				),
			).rejects.toThrow(ForbiddenException);
		});

		it('should throw BadRequestException if comment is missing or too short', async () => {
			prisma.report.findUnique.mockResolvedValue(resolvedReport);

			await expect(
				service.reopen(
					'report-id-1',
					{ comment: '   ' },
					{ id: 'manager-1', role: Role.MANAGER } as ActiveUser,
				),
			).rejects.toThrow(BadRequestException);
		});

		it('should transition RESOLVED to IN_PROGRESS, record history, and notify technician', async () => {
			prisma.report.findUnique.mockResolvedValue(resolvedReport);
			prisma.report.update.mockResolvedValue({
				...resolvedReport,
				status: ReportStatus.IN_PROGRESS,
			});

			const result = await service.reopen(
				'report-id-1',
				{ comment: '  La evidencia no corresponde al equipo reparado.  ' },
				{ id: 'manager-1', role: Role.MANAGER } as ActiveUser,
			);

			expect(prisma.report.update).toHaveBeenCalledWith({
				where: { id: 'report-id-1' },
				data: { status: ReportStatus.IN_PROGRESS },
			});
			expect(prisma.reportStatusHistory.create).toHaveBeenCalledWith({
				data: {
					status: ReportStatus.IN_PROGRESS,
					comment: 'La evidencia no corresponde al equipo reparado.',
					reportId: 'report-id-1',
					changedById: 'manager-1',
				},
			});
			expect(mockNotificationsService.createAndSend).toHaveBeenCalledWith(
				'tech-id-1',
				expect.stringContaining('La evidencia no corresponde al equipo reparado.'),
				'report-id-1',
			);
			expect(result).toEqual({ success: true });
		});
	});
});
