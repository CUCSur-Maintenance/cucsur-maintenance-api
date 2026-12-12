import {
	Injectable,
	ConflictException,
	NotFoundException,
	BadRequestException,
	ForbiddenException,
} from '@nestjs/common';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { Role, Prisma, ReportStatus } from '@prisma/client';
import { DepartmentFiltersDto } from './dto/department-filters.dto';
import { ActiveUser } from '@/interface/active-user.interface';
import {
	downgradeHeadIfNoRemainingDepartments,
	getHeadedDepartmentIds,
} from '@/common/utils/department-scope.util';
import {
	ApiDepartment,
	ApiDepartmentsListResponse,
} from './entities/department.entity';
import { randomBytes } from 'crypto';
import * as ExcelJS from 'exceljs';

interface ExcelDepartmentRow {
	rowNumber: number;
	name: string;
	isPublic: boolean;
	error?: string;
	enrollmentCode?: string;
}

@Injectable()
export class DepartmentsService {
	constructor(private prisma: PrismaService) {}

	async getStats() {
		const [total, publicCount, privateCount, withoutHead] =
			await Promise.all([
				this.prisma.department.count(),
				this.prisma.department.count({ where: { isPublic: true } }),
				this.prisma.department.count({ where: { isPublic: false } }),
				this.prisma.department.count({ where: { headUserId: null } }),
			]);

		return {
			total,
			public: publicCount,
			private: privateCount,
			withoutHead,
		};
	}

	async create(dto: CreateDepartmentDto) {
		if (dto.isPublic === false && !dto.enrollmentCode) {
			throw new BadRequestException(
				'El código de inscripción es obligatorio para departamentos restringidos',
			);
		}

		if (dto.headUserId) {
			await this.validateAndPrepareHeadAssignment(dto.headUserId);
		}

		try {
			return await this.prisma.$transaction(async (tx) => {
				const dept = await tx.department.create({
					data: {
						name: dto.name,
						headUserId: dto.headUserId || null,
						isPublic: dto.isPublic ?? true,
						enrollmentCode: dto.enrollmentCode || null,
					},
				});

				if (dto.headUserId) {
					const user = await tx.user.findUnique({
						where: { id: dto.headUserId },
					});
					const newRole =
						user?.role === Role.MANAGER
							? Role.MANAGER
							: Role.DEPARTMENT_HEAD;

					await tx.user.update({
						where: { id: dto.headUserId },
						data: {
							role: newRole,
							...(user?.departmentId ? {} : { departmentId: dept.id }),
						},
					});
				}

				return { success: true, id: dept.id };
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException('El nombre o código ya existe');
				}
			}

			throw error;
		}
	}

	async importFromExcel(file: Express.Multer.File) {
		const workbook = new ExcelJS.Workbook();
		try {
			await workbook.xlsx.load(file.buffer.buffer as ArrayBuffer);
		} catch {
			throw new BadRequestException(
				'El archivo no es un Excel (.xlsx) válido',
			);
		}

		const worksheet = workbook.worksheets[0];
		if (!worksheet || worksheet.actualRowCount === 0) {
			throw new BadRequestException('El archivo no contiene datos');
		}

		const { nameCol, isPublicCol } = this.readHeader(worksheet);

		const [existingNames, existingCodes] = await Promise.all([
			this.prisma.department.findMany({ select: { name: true } }),
			this.prisma.department.findMany({
				where: { enrollmentCode: { not: null } },
				select: { enrollmentCode: true },
			}),
		]);

		const dbNames = new Set(existingNames.map((d) => d.name.toLowerCase()));
		const usedCodes = new Set(
			existingCodes
				.map((c) => c.enrollmentCode)
				.filter((c): c is string => !!c),
		);

		const fileNames = new Set<string>();
		const parsed: ExcelDepartmentRow[] = [];

		for (let i = 2; i <= worksheet.actualRowCount; i++) {
			const row = worksheet.getRow(i);
			const name = (row.getCell(nameCol).text ?? '').trim();
			const rawIsPublic =
				isPublicCol > 0
					? (row.getCell(isPublicCol).text ?? '').trim()
					: '';

			if (!name && !rawIsPublic) continue;

			const item: ExcelDepartmentRow = {
				rowNumber: i,
				name,
				isPublic: true,
			};

			if (!name) {
				item.error = 'El nombre es obligatorio';
			} else {
				const normalizedName = name.toLowerCase();
				if (fileNames.has(normalizedName)) {
					item.error = 'El nombre se repite en el archivo';
				} else if (dbNames.has(normalizedName)) {
					item.error = 'Ya existe un departamento con ese nombre';
				} else {
					fileNames.add(normalizedName);
				}
			}

			if (rawIsPublic) {
				const normalized = this.normalizeText(rawIsPublic);
				if (
					['SI', 'VERDADERO', 'TRUE', '1', 'S', 'X'].includes(
						normalized,
					)
				) {
					item.isPublic = true;
				} else if (
					['NO', 'FALSO', 'FALSE', '0', 'N'].includes(normalized)
				) {
					item.isPublic = false;
				} else {
					item.error = 'Valor inválido para ES_PUBLICO (use SI/NO)';
				}
			}

			parsed.push(item);
		}

		if (parsed.length === 0) {
			throw new BadRequestException(
				'El archivo no contiene filas de datos',
			);
		}

		const failed = parsed.filter((r) => r.error).length;

		if (failed > 0) {
			const buffer = await this.buildResultWorkbook(parsed, false);
			return {
				buffer,
				total: parsed.length,
				created: 0,
				failed,
			};
		}

		for (const item of parsed) {
			if (item.isPublic) continue;
			item.enrollmentCode = this.generateEnrollmentCode(usedCodes);
			usedCodes.add(item.enrollmentCode);
		}

		try {
			await this.prisma.$transaction(
				parsed.map((item) =>
					this.prisma.department.create({
						data: {
							name: item.name,
							isPublic: item.isPublic,
							enrollmentCode: item.enrollmentCode ?? null,
						},
					}),
				),
			);
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'Algún nombre o código ya existe en la base de datos',
					);
				}
			}
			throw error;
		}

		const buffer = await this.buildResultWorkbook(parsed, true);
		return {
			buffer,
			total: parsed.length,
			created: parsed.length,
			failed: 0,
		};
	}

	async findAll(
		filters: DepartmentFiltersDto,
	): Promise<ApiDepartmentsListResponse> {
		const { page = 1, limit = 10, search, isPublic } = filters;
		const skip = (page - 1) * limit;

		const where: any = {};

		if (search) {
			where.OR = [
				{ name: { contains: search, mode: 'insensitive' } },
				{ head: { name: { contains: search, mode: 'insensitive' } } },
			];
		}

		if (isPublic !== undefined) where.isPublic = isPublic;

		const [data, total] = await this.prisma.$transaction([
			this.prisma.department.findMany({
				where,
				skip,
				take: limit,
				include: {
					head: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
							avatar: true,
						},
					},
					_count: {
						select: { members: true, reports: true },
					},
				},
				orderBy: { name: 'asc' },
			}),
			this.prisma.department.count({ where }),
		]);

		return {
			data: data.map((department) => ({
				id: department.id,
				name: department.name,
				isPublic: department.isPublic,
				enrollmentCode: department.enrollmentCode,
				bannerId: department.bannerId,
				createdAt: department.createdAt.toISOString(),
				requiresApproval: department.requiresApproval,
				head: department.head
					? {
							id: department.head.id,
							name: department.head.name,
							email: department.head.email,
							role: department.head.role,
							avatar: department.head.avatar,
						}
					: null,
				_count: department._count,
			})),
			meta: {
				total,
				page,
				lastPage: Math.ceil(total / limit),
				hasNextPage: page < Math.ceil(total / limit),
				hasPreviousPage: page > 1,
			},
		};
	}

	async findPublicDepartments() {
		return await this.prisma.department.findMany({
			select: {
				id: true,
				name: true,
			},
			where: { isPublic: true },
			orderBy: {
				name: 'asc',
			},
		});
	}

	async findMyDepartments(requester: ActiveUser): Promise<ApiDepartment[]> {
		const departments = await this.prisma.department.findMany({
			where: { headUserId: requester.id },
			include: {
				head: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						avatar: true,
					},
				},
				_count: {
					select: { members: true, reports: true },
				},
			},
			orderBy: { name: 'asc' },
		});

		if (departments.length === 0) {
			return [];
		}

		const pendingGroups = await this.prisma.report.groupBy({
			by: ['departmentId'],
			where: {
				departmentId: { in: departments.map((d) => d.id) },
				status: ReportStatus.PENDING_APPROVAL,
			},
			_count: { id: true },
		});

		const pendingByDept = new Map(
			pendingGroups.map((group) => [group.departmentId, group._count.id]),
		);

		return departments.map((department) => ({
			id: department.id,
			name: department.name,
			isPublic: department.isPublic,
			enrollmentCode: department.enrollmentCode,
			bannerId: department.bannerId,
			createdAt: department.createdAt.toISOString(),
			requiresApproval: department.requiresApproval,
			head: department.head
				? {
						id: department.head.id,
						name: department.head.name,
						email: department.head.email,
						role: department.head.role,
						avatar: department.head.avatar,
					}
				: null,
			_count: {
				...department._count,
				pendingReports: pendingByDept.get(department.id) ?? 0,
			},
		}));
	}

	async findOne(id: string, requester?: ActiveUser): Promise<ApiDepartment> {
		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can view any department
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				const headedIds = await getHeadedDepartmentIds(
					this.prisma,
					requester.id,
				);
				if (!headedIds.includes(id)) {
					throw new ForbiddenException(
						'No tiene permisos para ver este departamento.',
					);
				}
			} else {
				throw new ForbiddenException(
					'No tiene permisos para ver este departamento.',
				);
			}
		}

		const department = await this.prisma.department.findUnique({
			where: { id },
			include: {
				head: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						avatar: true,
					},
				},
				_count: {
					select: { members: true, reports: true },
				},
			},
		});

		if (!department)
			throw new NotFoundException('Departamento no encontrado');

		return {
			id: department.id,
			name: department.name,
			isPublic: department.isPublic,
			enrollmentCode: department.enrollmentCode,
			bannerId: department.bannerId,
			createdAt: department.createdAt.toISOString(),
			requiresApproval: department.requiresApproval,
			head: department.head
				? {
						id: department.head.id,
						name: department.head.name,
						email: department.head.email,
						role: department.head.role,
						avatar: department.head.avatar,
					}
				: null,
			_count: department._count,
		};
	}

	async update(id: string, dto: UpdateDepartmentDto, requester?: ActiveUser) {
		if (requester) {
			if (requester.role === Role.MANAGER) {
				// Manager can edit any department
			} else if (requester.role === Role.DEPARTMENT_HEAD) {
				const headedIds = await getHeadedDepartmentIds(
					this.prisma,
					requester.id,
				);
				if (!headedIds.includes(id)) {
					throw new ForbiddenException(
						'No tiene permisos para editar este departamento.',
					);
				}
			} else {
				throw new ForbiddenException(
					'No tiene permisos para editar este departamento.',
				);
			}
		}

		const existing = await this.prisma.department.findUnique({
			where: { id },
		});
		if (!existing)
			throw new NotFoundException('Departamento no encontrado');

		if (
			requester?.role === Role.DEPARTMENT_HEAD &&
			dto.headUserId !== undefined &&
			dto.headUserId !== existing.headUserId
		) {
			throw new ForbiddenException(
				'Solo el encargado general puede reasignar la jefatura de un departamento.',
			);
		}

		const isPublic = dto.isPublic ?? existing.isPublic;
		const enrollmentCode = dto.enrollmentCode ?? existing.enrollmentCode;

		if (isPublic === false && !enrollmentCode) {
			throw new BadRequestException(
				'Debe proporcionar un código para convertir el departamento a restringido',
			);
		}

		let userToPromoteId: string | null = null;
		let oldHeadToDowngradeId: string | null = null;

		// Si headUserId es enviado en el DTO (incluso si es null)
		if (
			dto.headUserId !== undefined &&
			dto.headUserId !== existing.headUserId
		) {
			if (dto.headUserId) {
				await this.validateAndPrepareHeadAssignment(dto.headUserId);
				userToPromoteId = dto.headUserId;
			}

			if (existing.headUserId) {
				oldHeadToDowngradeId = existing.headUserId;
			}
		}

		try {
			return await this.prisma.$transaction(async (tx) => {
				if (oldHeadToDowngradeId) {
					await downgradeHeadIfNoRemainingDepartments(
						tx,
						oldHeadToDowngradeId,
						id,
					);
				}

				if (userToPromoteId) {
					const user = await tx.user.findUnique({
						where: { id: userToPromoteId },
					});
					const newRole =
						user?.role === Role.MANAGER
							? Role.MANAGER
							: Role.DEPARTMENT_HEAD;

					await tx.user.update({
						where: { id: userToPromoteId },
						data: {
							role: newRole,
							...(user?.departmentId ? {} : { departmentId: id }),
						},
					});
				}

				await tx.department.update({
					where: { id },
					data: dto,
				});

				return { success: true };
			});
		} catch (error) {
			if (error instanceof Prisma.PrismaClientKnownRequestError) {
				if (error.code === 'P2002') {
					throw new ConflictException(
						'El nombre o el código ya están en uso',
					);
				}
			}
			throw error;
		}
	}

	private async validateAndPrepareHeadAssignment(headUserId: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: headUserId },
		});
		if (!user) {
			throw new NotFoundException('El usuario asignado no existe');
		}

		if (user.role === Role.TECHNICIAN) {
			throw new BadRequestException(
				'El usuario asignado no puede ser un técnico',
			);
		}

		return user;
	}

	async remove(id: string) {
		const dept = await this.prisma.department.findUnique({
			where: { id },
			include: { _count: { select: { reports: true } } },
		});

		if (!dept) throw new NotFoundException('Departamento no encontrado');

		// No borrar si hay historial para mantener integridad referencial
		if (dept._count.reports > 0) {
			throw new BadRequestException(
				'No se puede eliminar un departamento que tiene reportes asociados',
			);
		}

		return await this.prisma.$transaction(async (tx) => {
			if (dept.headUserId) {
				await downgradeHeadIfNoRemainingDepartments(
					tx,
					dept.headUserId,
					id,
				);
			}

			return await tx.department.delete({ where: { id } });
		});
	}

	private readHeader(worksheet: ExcelJS.Worksheet) {
		const headerRow = worksheet.getRow(1);
		let nameCol = 0;
		let isPublicCol = 0;

		headerRow.eachCell((cell, colNumber) => {
			const header = this.normalizeText(cell.text ?? '');
			if (header === 'NOMBRE') nameCol = colNumber;
			else if (header === 'ESPUBLICO' || header === 'PUBLICO') {
				isPublicCol = colNumber;
			}
		});

		if (!nameCol) {
			throw new BadRequestException(
				'La columna "NOMBRE" es obligatoria en la primera fila',
			);
		}

		return { nameCol, isPublicCol };
	}

	private normalizeText(value: string): string {
		return value
			.toUpperCase()
			.replace(/[ÁÀÄÂ]/g, 'A')
			.replace(/[ÉÈËÊ]/g, 'E')
			.replace(/[ÍÌÏÎ]/g, 'I')
			.replace(/[ÓÒÖÔ]/g, 'O')
			.replace(/[ÚÙÜÛ]/g, 'U')
			.replace(/Ñ/g, 'N')
			.replace(/[^A-Z0-9]/g, '');
	}

	private generateEnrollmentCode(usedCodes: Set<string>): string {
		let code = '';
		do {
			code = randomBytes(6)
				.readUIntBE(0, 6)
				.toString(36)
				.toUpperCase()
				.padStart(8, '0');
		} while (usedCodes.has(code));
		return code;
	}

	private async buildResultWorkbook(
		rows: ExcelDepartmentRow[],
		committed: boolean,
	) {
		const workbook = new ExcelJS.Workbook();
		const worksheet = workbook.addWorksheet('Resultado');

		worksheet.columns = [
			{ header: 'NOMBRE', key: 'name', width: 40 },
			{ header: 'ES_PUBLICO', key: 'isPublic', width: 14 },
			{ header: 'CODIGO_INSCRIPCION', key: 'code', width: 22 },
			{ header: 'ESTADO', key: 'status', width: 14 },
			{ header: 'DETALLE', key: 'detail', width: 50 },
		];

		worksheet.getRow(1).font = { bold: true };

		worksheet.addRows(
			rows.map((row) => ({
				name: row.name,
				isPublic: row.isPublic ? 'SI' : 'NO',
				code: row.enrollmentCode ?? '',
				status: row.error
					? 'Error'
					: committed
						? 'Creado'
						: 'Pendiente',
				detail:
					row.error ??
					(committed && row.enrollmentCode
						? 'Código generado automáticamente'
						: committed
							? ''
							: 'Importación cancelada por errores en otras filas'),
			})),
		);

		const buffer = await workbook.xlsx.writeBuffer();
		return Buffer.from(buffer);
	}
}
