import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	UseGuards,
	Query,
} from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { Role } from '@prisma/client';
import { DepartmentFiltersDto } from './dto/department-filters.dto';
import { GetUser } from '@/common/decorators/get-user.decorator';
import type { ActiveUser } from '@/interface/active-user.interface';

@Controller('departments')
@UseGuards(AuthGuard, RolesGuard)
export class DepartmentsController {
	constructor(private readonly departmentsService: DepartmentsService) {}

	@Post('create')
	@Roles(Role.MANAGER)
	create(@Body() createDepartmentDto: CreateDepartmentDto) {
		return this.departmentsService.create(createDepartmentDto);
	}

	@Get('list')
	@Roles(Role.MANAGER)
	findAll(@Query() filters: DepartmentFiltersDto) {
		return this.departmentsService.findAll(filters);
	}

	@Get('stats')
	@Roles(Role.MANAGER)
	getStats() {
		return this.departmentsService.getStats();
	}

	@Get(':id/view')
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	findOne(@Param('id') id: string, @GetUser() requester: ActiveUser) {
		return this.departmentsService.findOne(id, requester);
	}

	@Get('public/list')
	@Public()
	findPublicDepartments() {
		return this.departmentsService.findPublicDepartments();
	}

	@Patch(':id/edit')
	@Roles(Role.MANAGER, Role.DEPARTMENT_HEAD)
	update(
		@Param('id') id: string,
		@Body() updateDepartmentDto: UpdateDepartmentDto,
		@GetUser() requester: ActiveUser,
	) {
		return this.departmentsService.update(
			id,
			updateDepartmentDto,
			requester,
		);
	}

	@Delete('delete/:id')
	@Roles(Role.MANAGER)
	remove(@Param('id') id: string) {
		return this.departmentsService.remove(id);
	}
}
