import { Report } from '@prisma/client';

export class NotificationEntity {
	id!: string;
	message!: string;
	read!: boolean;
	createdAt!: Date;
	userId!: string;
	reportId!: string | null;
	report?: Report | null;
}

export type ApiNotification = {
	id: string;
	message: string;
	read: boolean;
	createdAt: Date | string;
	userId: string;
	reportId: string | null;
	report?: Report | null;
};
