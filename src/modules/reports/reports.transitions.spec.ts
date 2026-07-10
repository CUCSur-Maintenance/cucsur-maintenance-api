import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ReportStatus, Role, Campus, ImpactLevel } from '@prisma/client';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ActiveUser } from '@/interface/active-user.interface';

describe('ReportsService Transitions', () => {
	let service: ReportsService;
	let prisma: any;

	const mockPrisma = {
		report: {
			findUnique: jest.fn(),
			update: jest.fn(),
		},
		reportStatusHistory: {
			create: jest.fn(),
		},
		$transaction: jest.fn((cb) => cb(mockPrisma)),
	};

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ReportsService,
				{
					provide: PrismaService,
					useValue: mockPrisma,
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
		sede: Campus.CUCSUR_AUTLAN,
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

		it('should throw ForbiddenException if user role is not DEPARTMENT_HEAD', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);

			await expect(
				service.approve('report-id-1', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.MANAGER,
					departmentId: 'dept-id-1',
				} as ActiveUser),
			).rejects.toThrow(ForbiddenException);
		});

		it('should throw ForbiddenException if user belongs to a different department', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);

			await expect(
				service.approve('report-id-1', { comment: 'ok' }, {
					id: 'user-1',
					role: Role.DEPARTMENT_HEAD,
					departmentId: 'different-dept',
				} as ActiveUser),
			).rejects.toThrow(ForbiddenException);
		});

		it('should update status and create status history on successful approval', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);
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
					departmentId: 'dept-id-1',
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
			expect(result.status).toBe(ReportStatus.APPROVED);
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

		it('should reject pending approval report if user is department head of the same department', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);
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
			expect(result.status).toBe(ReportStatus.REJECTED);
		});

		it('should throw ForbiddenException if rejecting pending report as non-department head', async () => {
			prisma.report.findUnique.mockResolvedValue(dummyReport);

			await expect(
				service.reject(
					'report-id-1',
					{ comment: 'Rechazado por jefe' },
					{
						id: 'user-1',
						role: Role.MANAGER,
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
			expect(result.status).toBe(ReportStatus.REJECTED);
		});

		it('should throw ForbiddenException if rejecting approved report as department head', async () => {
			prisma.report.findUnique.mockResolvedValue({
				...dummyReport,
				status: ReportStatus.APPROVED,
			});

			await expect(
				service.reject(
					'report-id-1',
					{ comment: 'Rechazado por jefe' },
					{
						id: 'user-1',
						role: Role.DEPARTMENT_HEAD,
						departmentId: 'dept-id-1',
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
});
