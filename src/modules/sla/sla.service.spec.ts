import { Test, TestingModule } from '@nestjs/testing';
import { ReportStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { SlaService } from './sla.service';

jest.mock('@nestjs/schedule', () => ({
	Cron: () => () => {},
}));

describe('SlaService', () => {
	let service: SlaService;

	const mockPrisma = {
		report: {
			updateManyAndReturn: jest.fn(),
		},
		reportStatusHistory: {
			createMany: jest.fn(),
		},
		$transaction: jest.fn((cb: (tx: typeof mockPrisma) => unknown) =>
			cb(mockPrisma),
		),
	};

	beforeEach(async () => {
		jest.clearAllMocks();

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				SlaService,
				{ provide: PrismaService, useValue: mockPrisma },
			],
		}).compile();

		service = module.get<SlaService>(SlaService);
	});

	it('batch-escalates expired PENDING_APPROVAL reports and logs null changedById history', async () => {
		mockPrisma.report.updateManyAndReturn.mockResolvedValue([
			{ id: 'rep-1' },
			{ id: 'rep-2' },
		]);
		mockPrisma.reportStatusHistory.createMany.mockResolvedValue({
			count: 2,
		});

		const count = await service.escalateExpiredReports();

		expect(count).toBe(2);
		expect(mockPrisma.report.updateManyAndReturn).toHaveBeenCalledWith({
			where: {
				status: ReportStatus.PENDING_APPROVAL,
				slaDeadline: { lte: expect.any(Date) },
			},
			data: { status: ReportStatus.APPROVED },
			select: { id: true },
		});
		expect(mockPrisma.reportStatusHistory.createMany).toHaveBeenCalledWith({
			data: [
				{
					status: ReportStatus.APPROVED,
					comment: expect.stringContaining('SLA'),
					reportId: 'rep-1',
					changedById: null,
				},
				{
					status: ReportStatus.APPROVED,
					comment: expect.stringContaining('SLA'),
					reportId: 'rep-2',
					changedById: null,
				},
			],
		});
	});

	it('skips createMany when no reports are expired', async () => {
		mockPrisma.report.updateManyAndReturn.mockResolvedValue([]);

		const count = await service.escalateExpiredReports();

		expect(count).toBe(0);
		expect(mockPrisma.reportStatusHistory.createMany).not.toHaveBeenCalled();
	});

	it('prevents overlapping runs while an escalation is in progress', async () => {
		let resolveTx!: (val: { id: string }[]) => void;
		mockPrisma.report.updateManyAndReturn.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveTx = resolve;
				}),
		);

		const firstRun = service.escalateExpiredReports();
		const secondRunCount = await service.escalateExpiredReports();

		expect(secondRunCount).toBe(0);
		expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);

		resolveTx([]);
		expect(await firstRun).toBe(0);
	});
});
