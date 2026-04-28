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
import { PaginationDto } from '@/common/dto/pagination.dto';
import { DepartmentFiltersDto } from './dto/department-filters.dto';

@Controller('departments')
// @UseGuards(AuthGuard, RolesGuard)
// @Roles(Role.MANAGER)
export class DepartmentsController {
	constructor(private readonly departmentsService: DepartmentsService) {}

	@Post('create')
	create(@Body() createDepartmentDto: CreateDepartmentDto) {
		return this.departmentsService.create(createDepartmentDto);
	}

	@Get('list')
	findAll(@Query() filters: DepartmentFiltersDto) {
		return this.departmentsService.findAll(filters);
	}

	@Get('view/:id')
	findOne(@Param('id') id: string) {
		return this.departmentsService.findOne(id);
	}

	@Get('members/:id')
	findMembers(
		@Param('id') id: string,
		@Query() paginationDto: PaginationDto,
	) {
		return this.departmentsService.findMembers(id, paginationDto);
	}

	@Get('public/list')
	@Public()
	findPublicDepartments() {
		return this.departmentsService.findPublicDepartments();
	}

	@Patch('edit/:id')
	update(
		@Param('id') id: string,
		@Body() updateDepartmentDto: UpdateDepartmentDto,
	) {
		return this.departmentsService.update(id, updateDepartmentDto);
	}

	@Delete('delete/:id')
	remove(@Param('id') id: string) {
		return this.departmentsService.remove(id);
	}
}
