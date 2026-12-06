import {
	PrismaClient,
	Role,
	ReportType,
	ImpactLevel,
	Priority,
	Department,
	User,
	AccessCodeRole,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient({
	adapter: new PrismaPg({
		connectionString: process.env['DATABASE_URL'],
	}),
});

async function main() {
	const password = await bcrypt.hash('password123', 10);

	console.log('Start seeding...');

	// 1. Departamentos
	const departmentsData = [
		{ name: 'Ingeniería en Teleinformática', isPublic: true },
		{ name: 'Centro de Aprendizaje Global', isPublic: true },
		{
			name: 'Laboratorio de Química',
			isPublic: false,
			enrollmentCode: 'QUIMICA-2026',
		},
		{ name: 'Ingeniería Mecatrónica', isPublic: true },
	];

	const departments: Department[] = [];
	for (const dept of departmentsData) {
		const d = await prisma.department.upsert({
			where: { name: dept.name },
			update: {},
			create: dept,
		});
		departments.push(d);
	}

	const intel = departments[0];
	const cag = departments[1];
	const quimica = departments[2];
	const mecatronica = departments[3];

	// 2. Usuarios
	const usersData = [
		{
			email: 'member@cucsur.udg.mx',
			name: 'Julian Gabriel',
			role: Role.MEMBER,
			departmentId: intel.id,
		},
		{
			email: 'head@cucsur.udg.mx',
			name: 'Gemma Alejandra',
			role: Role.DEPARTMENT_HEAD,
			departmentId: intel.id,
		},
		{
			email: 'mecatronica@cucsur.udg.mx',
			name: 'Coordinador Mecatrónica',
			role: Role.DEPARTMENT_HEAD,
			departmentId: mecatronica.id,
		},
		{
			email: 'admin@cucsur.udg.mx',
			name: 'Admin Manager',
			role: Role.MANAGER,
		},
		{
			email: 'tech.electrico@cucsur.udg.mx',
			name: 'Juan Eléctrico',
			role: Role.TECHNICIAN,
			specialties: ['ELECTRICAL'],
		},
		{
			email: 'tech.computo@cucsur.udg.mx',
			name: 'Maria Cómputo',
			role: Role.TECHNICIAN,
			specialties: ['COMPUTER'],
		},
		{
			email: 'head.cag@cucsur.udg.mx',
			name: 'Roberto Aprendizaje',
			role: Role.DEPARTMENT_HEAD,
			departmentId: cag.id,
		},
		{
			email: 'member.cag@cucsur.udg.mx',
			name: 'Sofía Lenguas',
			role: Role.MEMBER,
			departmentId: cag.id,
		},
		{
			email: 'head.quimica@cucsur.udg.mx',
			name: 'Dra. Patricia Flores',
			role: Role.DEPARTMENT_HEAD,
			departmentId: quimica.id,
		},
		{
			email: 'member.quimica@cucsur.udg.mx',
			name: 'Carlos Laboratorio',
			role: Role.MEMBER,
			departmentId: quimica.id,
		},
		{
			email: 'tech.plomero@cucsur.udg.mx',
			name: 'Pedro Plomería',
			role: Role.TECHNICIAN,
			specialties: ['PLUMBING'],
		},
	];

	const users: User[] = [];
	for (const user of usersData) {
		const u = await prisma.user.upsert({
			where: { email: user.email },
			update: {
				role: user.role,
				departmentId: user.departmentId,
				specialties: user.specialties ?? [],
			},
			create: {
				...user,
				specialties: user.specialties ?? [],
				password,
			},
		});
		users.push(u);
	}

	const member = users[0];
	const headIntel = users[1];
	const headMecatronica = users[2];
	const manager = users[3];
	const techElec = users[4];
	const techComp = users[5];
	const headCag = users[6];
	const memberCag = users[7];
	const headQuimica = users[8];
	const memberQuimica = users[9];
	const techPlom = users[10];

	// Actualizar jefes de departamento
	await prisma.department.update({
		where: { id: intel.id },
		data: { headUserId: headIntel.id },
	});
	await prisma.department.update({
		where: { id: mecatronica.id },
		data: { headUserId: headMecatronica.id },
	});
	await prisma.department.update({
		where: { id: cag.id },
		data: { headUserId: headCag.id },
	});
	await prisma.department.update({
		where: { id: quimica.id },
		data: { headUserId: headQuimica.id },
	});

	// 3. Códigos de Acceso
	const accessCodes = [
		{
			code: 'TECH-2026',
			role: AccessCodeRole.TECHNICIAN,
			maxUses: 5,
			expiresAt: new Date('2027-01-01'),
		},
		{
			code: 'HEAD-2026',
			role: AccessCodeRole.DEPARTMENT_HEAD,
			maxUses: 3,
			expiresAt: new Date('2027-01-01'),
		},
	];

	for (const code of accessCodes) {
		await prisma.accessCode.upsert({
			where: { code: code.code },
			update: { maxUses: code.maxUses, expiresAt: code.expiresAt },
			create: code,
		});
	}

	// 4. Reportes de prueba
	const reportsData = [
		// ── Teleinformática ──────────────────────────────────────────
		{
			type: ReportType.FAULT,
			subject: 'Falla de red',
			sede: 'CUCSUR_AUTLAN',
			location: 'Edificio B, Aula 4',
			description: 'No hay conexión a internet por cable ni wifi.',
			category: 'COMPUTER',
			impact: ImpactLevel.HIGH,
			priority: Priority.HIGH,
			createdById: member.id,
			departmentId: intel.id,
			status: 'PENDING_APPROVAL',
		},
		{
			type: ReportType.FAULT,
			subject: 'Corto circuito en canaleta',
			sede: 'CUCSUR_AUTLAN',
			location: 'Edificio A, Laboratorio 1',
			description:
				'Hay chispas visibles en la canaleta eléctrica al encender los equipos.',
			category: 'ELECTRICAL',
			impact: ImpactLevel.HIGH,
			priority: Priority.URGENT,
			createdById: headIntel.id,
			departmentId: intel.id,
			status: 'APPROVED',
		},
		{
			type: ReportType.FAULT,
			subject: 'Proyector sin imagen',
			sede: 'CUCSUR_POSGRADOS',
			location: 'Edificio C, Aula 202',
			description:
				'El proyector enciende pero no proyecta imagen; el cable HDMI fue revisado.',
			category: 'COMPUTER',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: member.id,
			departmentId: intel.id,
			status: 'IN_PROGRESS',
			assignedToId: techComp.id,
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Préstamo de sillas',
			sede: 'CUCSUR_AUTLAN',
			location: 'Sala de usos múltiples',
			description:
				'Se requieren 30 sillas adicionales para evento académico del viernes.',
			category: 'FURNITURE_LOAN',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.HIGH,
			createdById: headIntel.id,
			departmentId: intel.id,
			status: 'CANCELLED',
		},
		// ── Centro de Aprendizaje Global ─────────────────────────────
		{
			type: ReportType.FAULT,
			subject: 'Mueble roto',
			sede: 'CUCSUR_AUTLAN',
			location: 'Sala de idiomas, cubículo 3',
			description:
				'El escritorio del cubículo 3 tiene una pata fracturada y es peligroso.',
			category: 'FURNITURE',
			impact: ImpactLevel.LOW,
			priority: Priority.NORMAL,
			createdById: memberCag.id,
			departmentId: cag.id,
			status: 'REJECTED',
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Materiales de oficina',
			sede: 'CUCSUR_AUTLAN',
			location: 'Coordinación CAG',
			description:
				'Se solicitan resmas de papel, cartuchos de tinta y folders para el semestre.',
			category: 'SUPPLIES',
			impact: ImpactLevel.LOW,
			priority: Priority.NORMAL,
			createdById: headCag.id,
			departmentId: cag.id,
			status: 'APPROVED',
		},
		{
			type: ReportType.FAULT,
			subject: 'Aire acondicionado inoperante',
			sede: 'CUCSUR_ANONAS',
			location: 'Aula de autoacceso',
			description:
				'El AC dejó de enfriar; el ventilador gira pero no enfría.',
			category: 'AC',
			impact: ImpactLevel.HIGH,
			priority: Priority.HIGH,
			createdById: memberCag.id,
			departmentId: cag.id,
			status: 'ASSIGNED',
			assignedToId: techElec.id,
		},
		{
			type: ReportType.FAULT,
			subject: 'Fuga menor de agua',
			sede: 'CUCSUR_ANONAS',
			location: 'Baño planta baja, CAG',
			description:
				'La llave del lavabo gotea continuamente; se desperdicia agua.',
			category: 'PLUMBING',
			impact: ImpactLevel.LOW,
			priority: Priority.LOW,
			createdById: headCag.id,
			departmentId: cag.id,
			status: 'RESOLVED',
			assignedToId: techPlom.id,
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Servicio de limpieza',
			sede: 'CUCSUR_ANONAS',
			location: 'Aulas CAG piso 1',
			description:
				'Se requiere limpieza profunda antes del inicio del nuevo semestre.',
			category: 'CLEANING',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: headCag.id,
			departmentId: cag.id,
			status: 'CLOSED',
		},
		// ── Laboratorio de Química ────────────────────────────────────
		{
			type: ReportType.FAULT,
			subject: 'Extractor de gases averiado',
			sede: 'CUCSUR_AUTLAN',
			location: 'Laboratorio de Química Orgánica',
			description:
				'El extractor de gases no enciende; hay riesgo de inhalación de vapores.',
			category: 'OTHER',
			impact: ImpactLevel.HIGH,
			priority: Priority.URGENT,
			createdById: memberQuimica.id,
			departmentId: quimica.id,
			status: 'PENDING_APPROVAL',
		},
		{
			type: ReportType.FAULT,
			subject: 'Toma eléctrica sin corriente',
			sede: 'CUCSUR_AUTLAN',
			location: 'Laboratorio de Análisis, mesa 5',
			description:
				'Cuatro contactos de la mesa 5 no tienen corriente; impide uso de equipos.',
			category: 'ELECTRICAL',
			impact: ImpactLevel.HIGH,
			priority: Priority.HIGH,
			createdById: headQuimica.id,
			departmentId: quimica.id,
			status: 'IN_PROGRESS',
			assignedToId: techElec.id,
		},
		{
			type: ReportType.FAULT,
			subject: 'Tubería con fuga',
			sede: 'CUCSUR_AUTLAN',
			location: 'Cuarto de reactivos',
			description:
				'La tubería de agua destilada tiene una fuga visible que moja el piso.',
			category: 'PLUMBING',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.HIGH,
			createdById: memberQuimica.id,
			departmentId: quimica.id,
			status: 'ASSIGNED',
			assignedToId: techPlom.id,
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Agua potable',
			sede: 'CUCSUR_AUTLAN',
			location: 'Área administrativa Química',
			description:
				'Se agotaron los garrafones; personal sin agua potable.',
			category: 'WATER',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: headQuimica.id,
			departmentId: quimica.id,
			status: 'CLOSED',
		},
		// ── Mecatrónica ───────────────────────────────────────────────
		{
			type: ReportType.FAULT,
			subject: 'Aire acondicionado ruidoso',
			sede: 'CUCSUR_POSGRADOS',
			location: 'Edificio Posgrados, Auditorio',
			description:
				'El aire acondicionado hace un ruido metálico muy fuerte.',
			category: 'AC',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: headMecatronica.id,
			departmentId: mecatronica.id,
			status: 'APPROVED',
		},
		{
			type: ReportType.FAULT,
			subject: 'Ventana rota',
			sede: 'CUCSUR_EL_GRULLO',
			location: 'Taller de Mecatrónica, pared norte',
			description:
				'El vidrio de la ventana está quebrado; representa un riesgo de cortes.',
			category: 'OTHER',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: headMecatronica.id,
			departmentId: mecatronica.id,
			status: 'RESOLVED',
			assignedToId: techElec.id,
		},
		{
			type: ReportType.FAULT,
			subject: 'Falla en tablero eléctrico',
			sede: 'CUCSUR_EL_GRULLO',
			location: 'Taller CNC, zona de máquinas',
			description:
				'El tablero eléctrico del taller CNC disparó el interruptor principal; máquinas inoperantes.',
			category: 'ELECTRICAL',
			impact: ImpactLevel.HIGH,
			priority: Priority.URGENT,
			createdById: headMecatronica.id,
			departmentId: mecatronica.id,
			status: 'IN_PROGRESS',
			assignedToId: techElec.id,
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Limpieza de taller',
			sede: 'CUCSUR_EL_GRULLO',
			location: 'Taller de Mecatrónica',
			description:
				'Se requiere limpieza de virutas y aceite acumulado en el piso del taller.',
			category: 'CLEANING',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: headMecatronica.id,
			departmentId: mecatronica.id,
			status: 'APPROVED',
		},
		// ── Sin departamento (solicitudes generales) ──────────────────
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Agua potable',
			sede: 'CUCSUR_AUTLAN',
			location: 'Oficina de Dirección',
			description: 'Se terminaron los garrafones de agua.',
			category: 'WATER',
			impact: ImpactLevel.LOW,
			priority: Priority.NORMAL,
			createdById: manager.id,
			status: 'ASSIGNED',
			assignedToId: techElec.id,
		},
		{
			type: ReportType.SERVICE_REQUEST,
			subject: 'Materiales para evento',
			sede: 'CUCSUR_ANONAS',
			location: 'Auditorio central',
			description:
				'Se solicitan mesas, sillas y extensiones para el evento de titulación.',
			category: 'FURNITURE_LOAN',
			impact: ImpactLevel.HIGH,
			priority: Priority.HIGH,
			createdById: manager.id,
			status: 'CLOSED',
		},
		{
			type: ReportType.FAULT,
			subject: 'Luminaria apagada',
			sede: 'CUCSUR_POSGRADOS',
			location: 'Estacionamiento, zona sur',
			description:
				'Cinco luminarias del estacionamiento sur llevan una semana apagadas.',
			category: 'ELECTRICAL',
			impact: ImpactLevel.MEDIUM,
			priority: Priority.NORMAL,
			createdById: manager.id,
			status: 'RESOLVED',
			assignedToId: techElec.id,
		},
	];

	const existingReports = await prisma.report.count();
	if (existingReports === 0) {
		for (const report of reportsData) {
			await prisma.report.create({
				data: report as any,
			});
		}
	}

	console.log('Seed completado exitosamente.');
}

main()
	.catch((e: unknown) => {
		console.error(e instanceof Error ? e.message : e);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
