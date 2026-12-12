import { JsonValue } from '@prisma/client/runtime/client';

export type ApiDepartment = {
	id: string;
	name: string;
	isPublic: boolean;
	enrollmentCode: string | null;
	bannerId: string | null;
	createdAt: string;
	requiresApproval: boolean;
	head: {
		id: string;
		name: string;
		email: string;
		role: string;
		avatar: JsonValue;
	} | null;
	_count: {
		members: number;
		reports: number;
		pendingReports?: number;
	};
};

export type PaginationMeta = {
	total: number;
	page: number;
	lastPage: number;
	hasNextPage: boolean;
	hasPreviousPage: boolean;
};

export type ApiDepartmentsListResponse = {
	data: ApiDepartment[];
	meta: PaginationMeta;
};
