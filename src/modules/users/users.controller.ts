import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	UseGuards,
	Req,
} from '@nestjs/common';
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
import { TechnicianFiltersDto } from './dto/technician-filters.dto';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';

@UseGuards(AuthGuard)
@Controller('users')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

	@Get('me')
	getProfile(@GetUser() user: any) {
		return this.usersService.findOne(user.id);
	}

	@Patch('me/edit')
	updateProfile(@GetUser() user: any, @Body() dto: UpdateMyProfileDto) {
		return this.usersService.updateProfile(user.id, dto);
	}

	@Get('list')
	findAll(@Query() filters: UserFiltersDto) {
		return this.usersService.findAll(filters);
	}

	@Get('technician/list')
	findTechnicians(@Query() filters: TechnicianFiltersDto) {
		return this.usersService.findTechnicians(filters);
	}

	@Get('view/:id')
	findOne(@Param('id') id: string) {
		return this.usersService.findOne(id);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch('edit/:id')
	update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
		return this.usersService.update(id, updateUserDto);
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
	@Roles(Role.MANAGER)
	@Patch('deactivate/:id')
	deactivate(@Param('id') id: string) {
		return this.usersService.deactivate(id);
	}

	@UseGuards(RolesGuard)
	@Roles(Role.MANAGER)
	@Patch('activate/:id')
	activate(@Param('id') id: string) {
		return this.usersService.activate(id);
	}
}
