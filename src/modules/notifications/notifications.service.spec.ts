import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as webPush from 'web-push';
import { SubscribeDto } from './dto/push-subscription.dto';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';
import { PrismaService } from '@/prisma/prisma.service';
import { Role } from '@prisma/client';

jest.mock('jose', () => ({
	jwtVerify: jest.fn(),
}));

jest.mock('web-push', () => ({
	setVapidDetails: jest.fn(),
	sendNotification: jest.fn(),
}));

describe('NotificationsService (Web Push)', () => {
	let service: NotificationsService;

	const mockPrisma = {
		notification: {
			create: jest.fn(),
		},
		user: {
			findMany: jest.fn(),
		},
		pushSubscription: {
			upsert: jest.fn(),
			deleteMany: jest.fn(),
			findMany: jest.fn(),
			delete: jest.fn(),
			update: jest.fn(),
		},
	};

	const mockGateway = {
		notifyUser: jest.fn(),
		isUserOnline: jest.fn(),
	};

	beforeEach(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				NotificationsService,
				{
					provide: PrismaService,
					useValue: mockPrisma,
				},
				{
					provide: NotificationsGateway,
					useValue: mockGateway,
				},
			],
		}).compile();

		service = module.get<NotificationsService>(NotificationsService);
		jest.clearAllMocks();
	});

	it('should upsert subscription on subscribe and accept expirationTime in ValidationPipe', async () => {
		const pipe = new ValidationPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
		});

		const browserJsonPayload = {
			endpoint: 'https://push.example.com/123',
			expirationTime: null,
			keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
		};

		const validated = await pipe.transform(browserJsonPayload, {
			type: 'body',
			metatype: SubscribeDto,
		});

		mockPrisma.pushSubscription.upsert.mockResolvedValue({ id: 'sub-1' });

		await service.subscribe('user-1', validated);

		expect(mockPrisma.pushSubscription.upsert).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { endpoint: browserJsonPayload.endpoint },
			}),
		);
	});

	it('should delete subscription on unsubscribe', async () => {
		mockPrisma.pushSubscription.deleteMany.mockResolvedValue({ count: 1 });

		await service.unsubscribe('user-1', 'https://push.example.com/123');

		expect(mockPrisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
			where: {
				userId: 'user-1',
				endpoint: 'https://push.example.com/123',
			},
		});
	});

	it('should delete expired subscription on 410 Gone', async () => {
		(service as any).vapidConfigured = true;
		mockPrisma.pushSubscription.findMany.mockResolvedValue([
			{ id: 'sub-dead', endpoint: 'https://push.example.com/dead', p256dh: 'k', auth: 'a' },
		]);
		mockPrisma.pushSubscription.delete.mockResolvedValue({});

		(webPush.sendNotification as jest.Mock).mockRejectedValueOnce({ statusCode: 410 });

		await service.sendPushToUser('user-1', { title: 'Test', body: 'Msg' });

		expect(mockPrisma.pushSubscription.delete).toHaveBeenCalledWith({
			where: { id: 'sub-dead' },
		});
	});

	it('should send notifications to all active users with the specified role', async () => {
		mockPrisma.user.findMany.mockResolvedValue([
			{ id: 'manager-1' },
			{ id: 'manager-2' },
		]);
		mockPrisma.notification.create.mockResolvedValue({ id: 'notif-1' });

		await service.createAndSendToRole(
			Role.MANAGER,
			'Alerta de prueba',
			'report-123',
		);

		expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
			where: { role: Role.MANAGER, isActive: true },
			select: { id: true },
		});
		expect(mockGateway.notifyUser).toHaveBeenCalledTimes(2);
		expect(mockPrisma.notification.create).toHaveBeenCalledWith({
			data: {
				userId: 'manager-1',
				message: 'Alerta de prueba',
				reportId: 'report-123',
			},
			include: { report: true },
		});
		expect(mockPrisma.notification.create).toHaveBeenCalledWith({
			data: {
				userId: 'manager-2',
				message: 'Alerta de prueba',
				reportId: 'report-123',
			},
			include: { report: true },
		});
	});
});
