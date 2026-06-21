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
import { TechnicianFiltersDto } from './dto/technician-filters.dto';

// @UseGuards(AuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
	constructor(private readonly usersService: UsersService) {}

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

	@Patch('edit/profile')
	updateProfile(@Req() req: any, @Body() dto: UpdateUserDto) {
		return this.usersService.update(req.user.id, dto);
	}

	// @Roles(Role.MANAGER)
	@Patch('edit/:id')
	update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
		return this.usersService.update(id, updateUserDto);
	}

	@Roles(Role.MANAGER)
	@Patch('edit/:id/role')
	changeRole(@Param('id') id: string, @Body() dto: ChangeRoleDto) {
		return this.usersService.changeRole(id, dto.role);
	}

	@Roles(Role.MANAGER)
	@Patch('edit/:id/department')
	assignDepartment(
		@Param('id') id: string,
		@Body() dto: AssignDepartmentDto,
	) {
		return this.usersService.assignDepartment(id, dto.departmentId ?? null);
	}

	// @Roles(Role.MANAGER)
	@Patch('deactivate/:id')
	deactivate(@Param('id') id: string) {
		return this.usersService.deactivate(id);
	}

	// @Roles(Role.MANAGER)
	@Patch('activate/:id')
	activate(@Param('id') id: string) {
		return this.usersService.activate(id);
	}
}
