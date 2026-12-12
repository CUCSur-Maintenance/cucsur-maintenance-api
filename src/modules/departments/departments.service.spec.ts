import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { Role, ReportStatus } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { ActiveUser } from '@/interface/active-user.interface';
import { DepartmentsService } from './departments.service';

describe('DepartmentsService - 1:N Headship', () => {
	let service: DepartmentsService;
	let prisma: any;

	beforeEach(async () => {
		prisma = {
			department: {
				findUnique: jest.fn(),
				findMany: jest.fn(),
				count: jest.fn(),
				create: jest.fn(),
				update: jest.fn(),
				delete: jest.fn(),
			},
			user: {
				findUnique: jest.fn(),
				update: jest.fn(),
			},
			report: {
				groupBy: jest.fn(),
			},
			$transaction: jest.fn((cb) => cb(prisma)),
		};

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				DepartmentsService,
				{ provide: PrismaService, useValue: prisma },
			],
		}).compile();

		service = module.get<DepartmentsService>(DepartmentsService);
	});

	it('allows assigning an existing DEPARTMENT_HEAD to an additional department while preserving their membership departmentId', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'head-1',
			role: Role.DEPARTMENT_HEAD,
			departmentId: 'dept-1',
		});
		prisma.department.create.mockResolvedValue({ id: 'dept-2' });

		const result = await service.create({
			name: 'Lab. Redes',
			headUserId: 'head-1',
		});

		expect(prisma.user.update).toHaveBeenCalledWith({
			where: { id: 'head-1' },
			data: { role: Role.DEPARTMENT_HEAD },
		});
		expect(result).toEqual({ success: true, id: 'dept-2' });
	});

	it('keeps old head as DEPARTMENT_HEAD when removed from one department if they still head another', async () => {
		prisma.department.findUnique.mockResolvedValue({
			id: 'dept-1',
			isPublic: true,
			enrollmentCode: null,
			headUserId: 'head-1',
		});
		prisma.user.findUnique.mockResolvedValue({
			role: Role.DEPARTMENT_HEAD,
		});
		prisma.department.count.mockResolvedValue(1);

		await service.update('dept-1', { headUserId: null });

		expect(prisma.user.update).not.toHaveBeenCalled();
		expect(prisma.department.update).toHaveBeenCalledWith({
			where: { id: 'dept-1' },
			data: { headUserId: null },
		});
	});

	it('downgrades old head to MEMBER when removed from their last headed department', async () => {
		prisma.department.findUnique.mockResolvedValue({
			id: 'dept-1',
			isPublic: true,
			enrollmentCode: null,
			headUserId: 'head-1',
		});
		prisma.user.findUnique.mockResolvedValue({
			role: Role.DEPARTMENT_HEAD,
		});
		prisma.department.count.mockResolvedValue(0);

		await service.update('dept-1', { headUserId: null });

		expect(prisma.user.update).toHaveBeenCalledWith({
			where: { id: 'head-1' },
			data: { role: Role.MEMBER },
		});
	});

	it('returns headed departments with pendingReports count from findMyDepartments', async () => {
		prisma.department.findMany.mockResolvedValue([
			{
				id: 'dept-1',
				name: 'Teleinformática',
				isPublic: true,
				enrollmentCode: null,
				bannerId: null,
				createdAt: new Date('2026-11-01T00:00:00Z'),
				requiresApproval: true,
				head: {
					id: 'head-1',
					name: 'Ana',
					email: 'ana@cucsur.udg.mx',
					role: Role.DEPARTMENT_HEAD,
					avatar: null,
				},
				_count: { members: 2, reports: 5 },
			},
			{
				id: 'dept-2',
				name: 'Lab. Redes',
				isPublic: false,
				enrollmentCode: 'REDES01',
				bannerId: null,
				createdAt: new Date('2026-11-02T00:00:00Z'),
				requiresApproval: true,
				head: {
					id: 'head-1',
					name: 'Ana',
					email: 'ana@cucsur.udg.mx',
					role: Role.DEPARTMENT_HEAD,
					avatar: null,
				},
				_count: { members: 4, reports: 3 },
			},
		]);
		prisma.report.groupBy.mockResolvedValue([
			{ departmentId: 'dept-2', _count: { id: 2 } },
		]);

		const result = await service.findMyDepartments({
			id: 'head-1',
			role: Role.DEPARTMENT_HEAD,
		} as ActiveUser);

		expect(result).toHaveLength(2);
		expect(result[0]._count).toEqual({
			members: 2,
			reports: 5,
			pendingReports: 0,
		});
		expect(result[1]._count).toEqual({
			members: 4,
			reports: 3,
			pendingReports: 2,
		});
	});

	it('forbids a DEPARTMENT_HEAD from viewing or reassigning heads on unauthorized departments', async () => {
		prisma.department.findMany.mockResolvedValue([{ id: 'dept-1' }]);

		await expect(
			service.findOne('dept-999', {
				id: 'head-1',
				role: Role.DEPARTMENT_HEAD,
			} as ActiveUser),
		).rejects.toThrow(ForbiddenException);

		prisma.department.findUnique.mockResolvedValue({
			id: 'dept-1',
			isPublic: true,
			enrollmentCode: null,
			headUserId: 'head-1',
		});

		await expect(
			service.update(
				'dept-1',
				{ headUserId: 'other-user' },
				{
					id: 'head-1',
					role: Role.DEPARTMENT_HEAD,
				} as ActiveUser,
			),
		).rejects.toThrow(ForbiddenException);
	});
});
