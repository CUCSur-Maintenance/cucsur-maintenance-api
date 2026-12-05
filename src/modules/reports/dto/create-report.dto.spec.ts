import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReportType } from '@prisma/client';
import { CreateReportDto } from './create-report.dto';

describe('CreateReportDto category validation', () => {
	const basePayload = {
		subject: 'Fuga de agua',
		sede: 'CUCSUR_AUTLAN',
		location: 'Edificio B, Aula 101',
		description: 'Detalle del reporte',
	};

	it('accepts a valid FaultCategory when type is FAULT', async () => {
		const dto = plainToInstance(CreateReportDto, {
			...basePayload,
			type: ReportType.FAULT,
			category: 'PLUMBING',
		});
		const errors = await validate(dto);
		expect(errors).toHaveLength(0);
	});

	it('accepts OTHER FaultCategory when type is FAULT', async () => {
		const dto = plainToInstance(CreateReportDto, {
			...basePayload,
			type: ReportType.FAULT,
			category: 'OTHER',
		});
		const errors = await validate(dto);
		expect(errors).toHaveLength(0);
	});

	it('rejects a ServiceCategory when type is FAULT', async () => {
		const dto = plainToInstance(CreateReportDto, {
			...basePayload,
			type: ReportType.FAULT,
			category: 'WATER',
		});
		const errors = await validate(dto);
		expect(errors.some((e) => e.property === 'category')).toBe(true);
	});

	it('accepts a valid ServiceCategory when type is SERVICE_REQUEST', async () => {
		const dto = plainToInstance(CreateReportDto, {
			...basePayload,
			type: ReportType.SERVICE_REQUEST,
			category: 'CLEANING',
		});
		const errors = await validate(dto);
		expect(errors).toHaveLength(0);
	});

	it('rejects a FaultCategory when type is SERVICE_REQUEST', async () => {
		const dto = plainToInstance(CreateReportDto, {
			...basePayload,
			type: ReportType.SERVICE_REQUEST,
			category: 'ELECTRICAL',
		});
		const errors = await validate(dto);
		expect(errors.some((e) => e.property === 'category')).toBe(true);
	});
});
