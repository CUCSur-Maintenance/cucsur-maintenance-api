import { Controller, Get, Body, Patch, Param, UseGuards } from '@nestjs/common';
import { UsersService } from './users.service';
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

	@Get('list')
	findAll(@GetUser() user: ActiveUser, @Query() filters: UserFiltersDto) {
		return this.usersService.findAll(user, filters);
	}

	@Get('stats')
	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	getStats() {
		return this.usersService.getStats();
	}

	@Get('technician/list')
	findTechnicians(@Query() filters: TechnicianFiltersDto) {
		return this.usersService.findTechnicians(filters);
	}

	@Get('view/:id')
	findOne(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.findOne(id, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch('edit/:id')
	update(
		@Param('id') id: string,
		@Body() updateUserDto: UpdateUserDto,
		@GetUser() requester: ActiveUser,
	) {
		return this.usersService.update(id, updateUserDto, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch('edit/:id/role')
	changeRole(@Param('id') id: string, @Body() dto: ChangeRoleDto) {
		return this.usersService.changeRole(id, dto.role);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch('edit/:id/department')
	assignDepartment(
		@Param('id') id: string,
		@Body() dto: AssignDepartmentDto,
	) {
		return this.usersService.assignDepartment(id, dto.departmentId ?? null);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch('deactivate/:id')
	deactivate(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.deactivate(id, requester);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	@Patch('activate/:id')
	activate(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.usersService.activate(id, requester);
	}
}
