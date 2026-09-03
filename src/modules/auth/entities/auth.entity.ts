import { ApiUser } from '@/modules/users/entities/user.entity';

export type AuthResponse = {
	token: string;
	user: ApiUser;
};

export type ApiSuccessResponse = {
	success: boolean;
};
