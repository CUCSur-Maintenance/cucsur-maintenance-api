import {
	WebSocketGateway,
	WebSocketServer,
	OnGatewayConnection,
	OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { jwtVerify } from 'jose';
import { PrismaService } from '@/prisma/prisma.service';
import { getHeadedDepartmentIds } from '@/common/utils/department-scope.util';

export interface JwtSocketPayload {
	id: string;
	email: string;
	role: string;
	departmentId: string | null;
	fullName: string;
}

@WebSocketGateway({
	cors: {
		origin: true,
		credentials: true,
	},
})
export class NotificationsGateway
	implements OnGatewayConnection, OnGatewayDisconnect
{
	@WebSocketServer()
	server: Server;

	private readonly secret = new TextEncoder().encode(
		process.env.JWT_SECRET || 'mi_llave_secreta_super_segura',
	);

	constructor(private readonly prisma: PrismaService) {}

	async handleConnection(client: Socket) {
		try {
			const authHeader = client.handshake.headers?.authorization;
			const token =
				client.handshake.auth?.token ||
				(typeof authHeader === 'string'
					? authHeader.replace(/^Bearer\s+/i, '')
					: undefined);

			if (!token) {
				client.disconnect();
				return;
			}

			const { payload } = await jwtVerify(token, this.secret);
			const user = payload as unknown as JwtSocketPayload;
			client.data.user = user;

			await client.join(`user:${user.id}`);

			const deptRooms = new Set<string>();
			if (user.departmentId) {
				deptRooms.add(user.departmentId);
			}
			if (user.role === 'DEPARTMENT_HEAD') {
				const headedIds = await getHeadedDepartmentIds(
					this.prisma,
					user.id,
				);
				for (const id of headedIds) {
					deptRooms.add(id);
				}
			}
			for (const deptId of deptRooms) {
				await client.join(`dept:${deptId}`);
			}

			if (user.role) {
				await client.join(`role:${user.role}`);
			}
		} catch {
			client.disconnect();
		}
	}

	handleDisconnect(client: Socket) {
		// Socket.io cleans up automatically the user rooms
	}

	isUserOnline(userId: string): boolean {
		return (this.server?.sockets?.adapter?.rooms?.get(`user:${userId}`)?.size ?? 0) > 0;
	}

	notifyUser(userId: string, notification: unknown) {
		this.server?.to(`user:${userId}`).emit('notification', notification);
	}

	notifyDepartment(departmentId: string, event: string, data: unknown) {
		this.server?.to(`dept:${departmentId}`).emit(event, data);
	}

	notifyRole(role: string, event: string, data: unknown) {
		this.server?.to(`role:${role}`).emit(event, data);
	}

	broadcast(event: string, data: unknown) {
		this.server?.emit(event, data);
	}
}
