import { TechnicianSpecialty } from '@/common/constants/domain.constants';
import { Role } from '@prisma/client';
import { JsonValue } from '@prisma/client/runtime/client';

export type ApiUser = {
	id: string;
	name: string;
	email: string;
	role: Role;
	isActive: boolean;
	avatar?: JsonValue | null;
	specialties: TechnicianSpecialty[];
	department: {
		id: string;
		name: string;
	} | null;
	headedDepartments?: {
		id: string;
		name: string;
	}[];
	createdAt: Date | string;
};
