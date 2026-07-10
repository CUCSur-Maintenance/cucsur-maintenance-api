import {
	Injectable,
	UnauthorizedException,
	ConflictException,
	BadRequestException,
	NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SignJWT, jwtVerify } from 'jose';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Role, AccessCodeRole, TechnicianSpecialty } from '@prisma/client';

@Injectable()
export class AuthService {
	private readonly secret: Uint8Array;

	constructor(private prisma: PrismaService) {
		this.secret = new TextEncoder().encode(
			process.env.JWT_SECRET || 'mi_llave_secreta_super_segura',
		);
	}

	async login(dto: LoginDto) {
		const user = await this.prisma.user.findUnique({
			where: { email: dto.email },
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				isActive: true,
				avatar: true,
				department: {
					select: {
						id: true,
						name: true,
					},
				},
				password: true,
			},
		});

		if (!user) {
			throw new UnauthorizedException(
				'El correo electrónico o la contraseña son incorrectos.',
			);
		}

		if (!user.isActive) {
			throw new UnauthorizedException(
				'Su cuenta está inactiva. Por favor, contacte al administrador.',
			);
		}

		const isPasswordValid = await bcrypt.compare(
			dto.password!,
			user.password,
		);
		if (!isPasswordValid) {
			throw new UnauthorizedException(
				'El correo electrónico o la contraseña son incorrectos.',
			);
		}

		const token = await new SignJWT({
			id: user.id,
			email: user.email,
			role: user.role,
			departmentId: user.department?.id,
		})
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuedAt()
			.setExpirationTime('24h')
			.sign(this.secret);

		const { password, ...userWithoutPassword } = user;

		return { token, user: userWithoutPassword };
	}

	async register(dto: RegisterDto) {
		const existingUser = await this.prisma.user.findUnique({
			where: { email: dto.email },
		});
		if (existingUser) {
			throw new ConflictException(
				'El correo electrónico ya está registrado.',
			);
		}

		const hashedPassword = await bcrypt.hash(dto.password, 10);

		if (dto.accessCode) {
			// Flow 2: Registration using access code for DEPARTMENT_HEAD or TECHNICIAN
			return this.prisma.$transaction(async (tx) => {
				const accessCode = await tx.accessCode.findUnique({
					where: { code: dto.accessCode },
				});

				if (!accessCode) {
					throw new BadRequestException(
						'El código de acceso no es válido.',
					);
				}

				if (new Date() > new Date(accessCode.expiresAt)) {
					throw new BadRequestException(
						'El código de acceso ha vencido.',
					);
				}

				if (accessCode.currentUses >= accessCode.maxUses) {
					throw new BadRequestException(
						'El código de acceso ha superado su límite de usos.',
					);
				}

				let role: Role;
				let specialty: TechnicianSpecialty | null = null;
				let departmentId: string | null = null;

				if (accessCode.role === AccessCodeRole.TECHNICIAN) {
					role = Role.TECHNICIAN;
					if (!dto.specialty) {
						throw new BadRequestException(
							'La especialidad es obligatoria para los técnicos.',
						);
					}
					specialty = dto.specialty;
				} else if (accessCode.role === AccessCodeRole.DEPARTMENT_HEAD) {
					role = Role.DEPARTMENT_HEAD;
					departmentId = accessCode.departmentId;
				} else {
					throw new BadRequestException(
						'Rol de código de acceso no soportado.',
					);
				}

				// Create the user
				const user = await tx.user.create({
					data: {
						name: dto.name,
						email: dto.email,
						password: hashedPassword,
						role,
						specialty,
						departmentId,
						accessCodeId: accessCode.id,
					},
				});

				// Update access code usage
				await tx.accessCode.update({
					where: { id: accessCode.id },
					data: {
						currentUses: {
							increment: 1,
						},
					},
				});

				// If DEPARTMENT_HEAD and departmentId is set, update department's head
				if (role === Role.DEPARTMENT_HEAD && departmentId) {
					await tx.department.update({
						where: { id: departmentId },
						data: {
							headUserId: user.id,
						},
					});
				}

				const { password, ...userWithoutPassword } = user;
				return userWithoutPassword;
			});
		} else {
			// Flow 1: Conventional registration (defaults to MEMBER role)
			let departmentId = dto.departmentId || null;

			if (dto.enrollmentCode && !departmentId) {
				const department = await this.prisma.department.findUnique({
					where: { enrollmentCode: dto.enrollmentCode },
				});

				if (!department) {
					throw new BadRequestException(
						'El código de inscripción especificado no es válido.',
					);
				}
				departmentId = department.id;
			} else if (dto.departmentId) {
				const department = await this.prisma.department.findUnique({
					where: { id: dto.departmentId },
				});

				if (!department) {
					throw new NotFoundException(
						'El departamento especificado no existe.',
					);
				}

				if (department.enrollmentCode) {
					if (department.enrollmentCode !== dto.enrollmentCode) {
						throw new BadRequestException(
							'El código de inscripción para el departamento es incorrecto.',
						);
					}
				}
			}

			const user = await this.prisma.user.create({
				data: {
					name: dto.name,
					email: dto.email,
					password: hashedPassword,
					role: Role.MEMBER,
					departmentId,
				},
			});

			const { password, ...userWithoutPassword } = user;
			return userWithoutPassword;
		}
	}

	async validateAccessCode(code: string) {
		const accessCode = await this.prisma.accessCode.findUnique({
			where: { code },
			include: {
				department: {
					select: {
						name: true,
					},
				},
			},
		});

		if (!accessCode) {
			throw new BadRequestException(
				'El código de acceso no es válido.',
			);
		}

		if (new Date() > new Date(accessCode.expiresAt)) {
			throw new BadRequestException(
				'El código de acceso ha vencido.',
			);
		}

		if (accessCode.currentUses >= accessCode.maxUses) {
			throw new BadRequestException(
				'El código de acceso ha superado su límite de usos.',
			);
		}

		return {
			role: accessCode.role,
			departmentName: accessCode.department?.name || null,
		};
	}

	async verifyToken(token: string) {
		try {
			const { payload } = await jwtVerify(token, this.secret);
			return payload;
		} catch (error) {
			throw new Error('Token is invalid or expired');
		}
	}
}
