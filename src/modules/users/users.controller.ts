import {
	Controller,
	Get,
	Body,
	Patch,
	Param,
	UseGuards,
	Post,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangeRoleDto } from './dto/chnage-role.dto';
import { AssignDepartmentDto } from './dto/assign-department.dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { UserFiltersDto } from './dto/user-filters.dto';
import { Query } from '@nestjs/common';
import { GetUser } from '@/common/decorators/get-user.decorator';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UpdateAvatarDto } from './dto/update-avatar-dto';
import { TechnicianFiltersDto } from './dto/technician-filters.dto';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import type { ActiveUser } from '@/interface/active-user.interface';

@UseGuards(AuthGuard)
@Controller('users')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

	@Get('me')
	getProfile(@GetUser() user: ActiveUser) {
		return this.usersService.findOne(user.id, user);
	}

	@Patch('me/edit')
	updateProfile(
		@GetUser() user: ActiveUser,
		@Body() dto: UpdateMyProfileDto,
	) {
		return this.usersService.updateProfile(user.id, dto);
	}

	@Patch('me/avatar')
	updateAvatar(@GetUser() user: ActiveUser, @Body() dto: UpdateAvatarDto) {
		return this.usersService.updateAvatar(user.id, dto);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Post('create')
	create(@Body() dto: CreateUserDto, @GetUser() requester: ActiveUser) {
		return this.usersService.create(dto, requester);
	}

	@Get('list')
	findAll(@GetUser() user: ActiveUser, @Query() filters: UserFiltersDto) {
		return this.usersService.findAll(user, filters);
	}

	@Get('stats')
	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	getStats(
		@GetUser() user: ActiveUser,
		@Query('departmentId') departmentId?: string,
	) {
		return this.usersService.getStats(user, departmentId);
	}

	@Get('technician/list')
	findTechnicians(@Query() filters: TechnicianFiltersDto) {
		return this.usersService.findTechnicians(filters);
	}

	@Get(':id/view')
	findOne(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.findOne(id, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch(':id/edit')
	update(
		@Param('id') id: string,
		@Body() updateUserDto: UpdateUserDto,
		@GetUser() requester: ActiveUser,
	) {
		return this.usersService.update(id, updateUserDto, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch(':id/edit/role')
	changeRole(@Param('id') id: string, @Body() dto: ChangeRoleDto) {
		return this.usersService.changeRole(id, dto);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch(':id/edit/department')
	assignDepartment(
		@Param('id') id: string,
		@Body() dto: AssignDepartmentDto,
	) {
		return this.usersService.assignDepartment(id, dto.departmentId ?? null);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch(':id/deactivate')
	deactivate(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.deactivate(id, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch(':id/activate')
	activate(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.activate(id, requester);
	}
}
