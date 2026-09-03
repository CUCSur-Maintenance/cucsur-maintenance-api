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
				update: jest.fn(),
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

	it('should downgrade old department head when changing MEMBER to DEPARTMENT_HEAD', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u1',
			role: Role.MEMBER,
			departmentId: 'd1',
		});
		prisma.department.findUnique.mockResolvedValue({
			id: 'd1',
			headUserId: 'old-head',
		});
		prisma.user.update.mockImplementation(({ where, data }) => ({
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

	it('should clear specialty and unassign active reports when TECHNICIAN changes to MEMBER', async () => {
		prisma.user.findUnique.mockResolvedValue({
			id: 'u-tech',
			role: Role.TECHNICIAN,
			specialties: ['ELECTRICAL'],
			headOfDepartment: null,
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
		it('should downgrade old department head when assigning a DEPARTMENT_HEAD to a department with an existing head', async () => {
			prisma.user.findUnique.mockResolvedValue({
				id: 'dh-new',
				role: Role.DEPARTMENT_HEAD,
				headOfDepartment: null,
			});
			prisma.department.findUnique.mockImplementation(
				async ({ where }: any) => {
					if (where.id === 'd2') {
						return { id: 'd2', headUserId: 'dh-old' };
					}
					return null;
				},
			);
			prisma.user.update.mockImplementation(({ where, data }: any) => ({
				id: where.id,
				...data,
			}));

			await service.assignDepartment('dh-new', 'd2');

			expect(prisma.user.update).toHaveBeenCalledWith({
				where: { id: 'dh-old' },
				data: { role: Role.MEMBER },
			});
			expect(prisma.department.update).toHaveBeenCalledWith({
				where: { id: 'd2' },
				data: { headUserId: 'dh-new' },
			});
		});

		it('should release old department when a DEPARTMENT_HEAD moves to a new department', async () => {
			prisma.user.findUnique.mockResolvedValue({
				id: 'dh1',
				role: Role.DEPARTMENT_HEAD,
				headOfDepartment: { id: 'd1' },
			});
			prisma.department.findUnique.mockImplementation(
				async ({ where }: any) => {
					if (where.id === 'd2') {
						return { id: 'd2', headUserId: null };
					}
					return null;
				},
			);

			await service.assignDepartment('dh1', 'd2');

			expect(prisma.department.update).toHaveBeenCalledWith({
				where: { id: 'd1' },
				data: { headUserId: null },
			});
			expect(prisma.department.update).toHaveBeenCalledWith({
				where: { id: 'd2' },
				data: { headUserId: 'dh1' },
			});
		});
	});
});
