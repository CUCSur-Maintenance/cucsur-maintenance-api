import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '@/prisma/prisma.service';
import { Role, ReportStatus } from '@prisma/client';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('UsersService - changeRole', () => {
	let service: UsersService;
	let prisma: any;

	beforeEach(async () => {
		prisma = {
			user: {
				findUnique: jest.fn(),
				update: jest.fn(),
			},
			department: {
				findUnique: jest.fn(),
				findMany: jest.fn(),
				count: jest.fn(),
				update: jest.fn(),
				updateMany: jest.fn(),
			},
			report: {
				findMany: jest.fn(),
				updateMany: jest.fn(),
			},
			$transaction: jest.fn((cb) => cb(prisma)),
		};

		const module: TestingModule = await Test.createTestingModule({
			providers: [
				UsersService,
				{ provide: PrismaService, useValue: prisma },
			],
		}).compile();

		service = module.get<UsersService>(UsersService);
	});

	it('should throw NotFoundException if user does not exist', async () => {
		prisma.user.findUnique.mockResolvedValue(null);

		await expect(
			service.changeRole('non-existent', { role: Role.MEMBER }),
		).rejects.toThrow(NotFoundException);
	});

	it('should throw BadRequestException when changing to TECHNICIAN without specialties', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u1',
			role: Role.MEMBER,
		});

		await expect(
			service.changeRole('u1', {
				role: Role.TECHNICIAN,
				specialties: [],
			}),
		).rejects.toThrow(BadRequestException);
	});

	it('should throw BadRequestException when changing to DEPARTMENT_HEAD without departmentId', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u1',
			role: Role.MEMBER,
			departmentId: null,
		});

		await expect(
			service.changeRole('u1', { role: Role.DEPARTMENT_HEAD }),
		).rejects.toThrow(BadRequestException);
	});

	it('should downgrade old department head when changing MEMBER to DEPARTMENT_HEAD if they head no other departments', async () => {
		prisma.user.findUnique.mockImplementation(({ where }: any) => {
			if (where.id === 'u1') {
				return {
					id: 'u1',
					role: Role.MEMBER,
					departmentId: 'd1',
					headedDepartments: [],
				};
			}
			if (where.id === 'old-head') {
				return { role: Role.DEPARTMENT_HEAD };
			}
			return null;
		});
		prisma.department.findUnique.mockResolvedValue({
			id: 'd1',
			headUserId: 'old-head',
		});
		prisma.department.count.mockResolvedValue(0);
		prisma.user.update.mockImplementation(({ where, data }: any) => ({
			id: where.id,
			...data,
		}));

		await service.changeRole('u1', { role: Role.DEPARTMENT_HEAD });

		expect(prisma.user.update).toHaveBeenCalledWith({
			where: { id: 'old-head' },
			data: { role: Role.MEMBER },
		});
		expect(prisma.department.update).toHaveBeenCalledWith({
			where: { id: 'd1' },
			data: { headUserId: 'u1' },
		});
	});

	it('should keep old department head role when replaced on one department if they still head others', async () => {
		prisma.user.findUnique.mockImplementation(({ where }: any) => {
			if (where.id === 'u1') {
				return {
					id: 'u1',
					role: Role.MEMBER,
					departmentId: 'd1',
					headedDepartments: [],
				};
			}
			if (where.id === 'old-head') {
				return { role: Role.DEPARTMENT_HEAD };
			}
			return null;
		});
		prisma.department.findUnique.mockResolvedValue({
			id: 'd1',
			headUserId: 'old-head',
		});
		prisma.department.count.mockResolvedValue(1);
		prisma.user.update.mockImplementation(({ where, data }: any) => ({
			id: where.id,
			...data,
		}));

		await service.changeRole('u1', { role: Role.DEPARTMENT_HEAD });

		expect(prisma.user.update).not.toHaveBeenCalledWith({
			where: { id: 'old-head' },
			data: { role: Role.MEMBER },
		});
		expect(prisma.department.update).toHaveBeenCalledWith({
			where: { id: 'd1' },
			data: { headUserId: 'u1' },
		});
	});

	it('should release all headed departments when DEPARTMENT_HEAD changes to MEMBER', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u-head',
			role: Role.DEPARTMENT_HEAD,
			headedDepartments: [{ id: 'd1' }, { id: 'd2' }],
		});
		prisma.user.update.mockImplementation(({ where, data }: any) => ({
			id: where.id,
			...data,
		}));

		await service.changeRole('u-head', { role: Role.MEMBER });

		expect(prisma.department.updateMany).toHaveBeenCalledWith({
			where: { headUserId: 'u-head' },
			data: { headUserId: null },
		});
	});

	it('should clear specialty and unassign active reports when TECHNICIAN changes to MEMBER', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u-tech',
			role: Role.TECHNICIAN,
			specialties: ['ELECTRICAL'],
			headedDepartments: [],
		});
		prisma.report.findMany.mockResolvedValue([{ id: 'rep1' }]);
		prisma.user.update.mockImplementation(({ where, data }) => ({
			id: where.id,
			...data,
		}));

		await service.changeRole('u-tech', { role: Role.MEMBER });

		expect(prisma.report.updateMany).toHaveBeenCalledWith({
			where: { id: { in: ['rep1'] } },
			data: { assignedToId: null, status: ReportStatus.APPROVED },
		});
		expect(prisma.user.update).toHaveBeenCalledWith({
			where: { id: 'u-tech' },
			data: { role: Role.MEMBER, specialties: [] },
			select: expect.any(Object),
		});
	});

	describe('assignDepartment', () => {
		it('should update user department membership without altering headUserId on departments', async () => {
			prisma.user.findUnique.mockResolvedValue({
				id: 'dh1',
				role: Role.DEPARTMENT_HEAD,
			});
			prisma.department.findUnique.mockResolvedValue({
				id: 'd2',
				headUserId: 'dh-other',
			});
			prisma.user.update.mockResolvedValue({
				id: 'dh1',
				departmentId: 'd2',
				department: { id: 'd2', name: 'Dept 2' },
				headedDepartments: [{ id: 'd1', name: 'Dept 1' }],
			});

			const res = await service.assignDepartment('dh1', 'd2');

			expect(prisma.department.update).not.toHaveBeenCalled();
			expect(prisma.user.update).toHaveBeenCalledWith({
				where: { id: 'dh1' },
				data: { departmentId: 'd2' },
				include: {
					department: true,
					headedDepartments: {
						select: { id: true, name: true },
						orderBy: { name: 'asc' },
					},
				},
			});
			expect(res.departmentId).toBe('d2');
		});
	});
});
