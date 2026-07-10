import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	Query,
	UseGuards,
} from '@nestjs/common';
import { AccessCodesService } from './access-codes.service';
import { CreateAccessCodeDto } from './dto/create-access-code.dto';
import { UpdateAccessCodeDto } from './dto/update-access-code.dto';
import { AccessCodeFiltersDto } from './dto/access-code-filters.dto';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('access-codes')
export class AccessCodesController {
	constructor(private readonly accessCodesService: AccessCodesService) {}

	@Get('stats')
	@UseGuards(AuthGuard, RolesGuard)
	@Roles(Role.MANAGER)
	getStats() {
		return this.accessCodesService.getStats();
	}

	@Post('create')
	create(@Body() dto: CreateAccessCodeDto) {
		  return this.accessCodesService.create(dto);
	}

	@Get('list')
	findAll(@Query() filters: AccessCodeFiltersDto) {
		return this.accessCodesService.findAll(filters);
	}

	@Get('view/:id')
	findOne(@Param('id') id: string) {
		return this.accessCodesService.findOne(id);
	}

	@Patch('update/:id')
	update(
		@Param('id') id: string,
		@Body() updateAccessCodeDto: UpdateAccessCodeDto,
	) {
		return this.accessCodesService.update(id, updateAccessCodeDto);
	}

	@Delete('delete/:id')
	remove(@Param('id') id: string) {
		return this.accessCodesService.remove(id);
	}
}
