import {
	Controller,
	Get,
	Post,
	Body,
	Patch,
	Param,
	Delete,
	Query,
} from '@nestjs/common';
import { AccessCodesService } from './access-codes.service';
import { CreateAccessCodeDto } from './dto/create-access-code.dto';
import { UpdateAccessCodeDto } from './dto/update-access-code.dto';
import { PaginationDto } from '@/common/dto/pagination.dto';

@Controller('access-codes')
export class AccessCodesController {
	constructor(private readonly accessCodesService: AccessCodesService) {}

	@Post('create')
	create(@Body() dto: CreateAccessCodeDto) {
		  return this.accessCodesService.create(dto);
	}

	@Get('list')
	findAll(@Query()paginationDto: PaginationDto) {
		return this.accessCodesService.findAll();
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
