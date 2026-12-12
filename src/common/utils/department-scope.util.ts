import { ForbiddenException } from '@nestjs/common';
import { Prisma, PrismaClient, Role } from '@prisma/client';

type PrismaReader = Pick<PrismaClient, 'department'> | Pick<Prisma.TransactionClient, 'department'>;

/**
 * Returns the IDs of all departments coordinated (`headUserId`) by `userId`.
 */
export async function getHeadedDepartmentIds(
	prisma: PrismaReader,
	userId: string,
): Promise<string[]> {
	const departments = await prisma.department.findMany({
		where: { headUserId: userId },
		select: { id: true },
	});
	return departments.map((dept) => dept.id);
}

/**
 * Resolves the allowed department IDs for a `DEPARTMENT_HEAD` requester.
 * If `requestedDepartmentId` is provided, verifies that the coordinator heads it.
 */
export async function resolveHeadScopedDepartmentIds(
	prisma: PrismaReader,
	userId: string,
	requestedDepartmentId?: string,
): Promise<string[]> {
	const headedIds = await getHeadedDepartmentIds(prisma, userId);

	if (requestedDepartmentId) {
		if (!headedIds.includes(requestedDepartmentId)) {
			throw new ForbiddenException(
				'No tienes permisos sobre este departamento.',
			);
		}
		return [requestedDepartmentId];
	}

	return headedIds;
}

/**
 * Downgrades a `DEPARTMENT_HEAD` back to `MEMBER` only when they no longer
 * oversee any remaining departments (excluding `excludeDepartmentId` if the
 * caller is updating/deleting that department in the same transaction).
 */
export async function downgradeHeadIfNoRemainingDepartments(
	tx: Prisma.TransactionClient,
	userId: string,
	excludeDepartmentId?: string,
): Promise<void> {
	const user = await tx.user.findUnique({
		where: { id: userId },
		select: { role: true },
	});

	if (!user || user.role !== Role.DEPARTMENT_HEAD) {
		return;
	}

	const remainingCount = await tx.department.count({
		where: {
			headUserId: userId,
			...(excludeDepartmentId ? { NOT: { id: excludeDepartmentId } } : {}),
		},
	});

	if (remainingCount === 0) {
		await tx.user.update({
			where: { id: userId },
			data: { role: Role.MEMBER },
		});
	}
}
