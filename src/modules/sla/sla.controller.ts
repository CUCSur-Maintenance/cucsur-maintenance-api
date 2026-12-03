import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '@/common/decorators/roles.decorator';
import { AuthGuard } from '@/common/guards/auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { SlaService } from './sla.service';

@Controller('sla')
@UseGuards(AuthGuard, RolesGuard)
export class SlaController {
	constructor(private readonly slaService: SlaService) {}

	@Post('run')
	@Roles(Role.MANAGER)
	@ApiOperation({
		summary: 'Ejecuta manualmente la escalación de reportes con SLA vencido',
	})
	async runEscalation() {
		const escalatedCount = await this.slaService.escalateExpiredReports();
		return { escalatedCount };
	}
}
