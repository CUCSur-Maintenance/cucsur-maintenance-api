export const FaultCategory = {
	ELECTRICAL: 'ELECTRICAL',
	PLUMBING: 'PLUMBING',
	AC: 'AC',
	COMPUTER: 'COMPUTER',
	FURNITURE: 'FURNITURE',
	OTHER: 'OTHER',
} as const;
export type FaultCategory = (typeof FaultCategory)[keyof typeof FaultCategory];
export const FAULT_CATEGORIES = Object.values(FaultCategory);

export const ServiceCategory = {
	WATER: 'WATER',
	CLEANING: 'CLEANING',
	SUPPLIES: 'SUPPLIES',
	FURNITURE_LOAN: 'FURNITURE_LOAN',
} as const;
export type ServiceCategory =
	(typeof ServiceCategory)[keyof typeof ServiceCategory];
export const SERVICE_CATEGORIES = Object.values(ServiceCategory);

export type ReportCategory = FaultCategory | ServiceCategory;
export const REPORT_CATEGORIES: readonly ReportCategory[] = [
	...FAULT_CATEGORIES,
	...SERVICE_CATEGORIES,
];

export const TechnicianSpecialty = {
	ELECTRICAL: 'ELECTRICAL',
	GARDENING: 'GARDENING',
	PLUMBING: 'PLUMBING',
	HVAC: 'HVAC',
	COMPUTER: 'COMPUTER',
	CLEANING: 'CLEANING',
	GENERAL: 'GENERAL',
} as const;
export type TechnicianSpecialty =
	(typeof TechnicianSpecialty)[keyof typeof TechnicianSpecialty];
export const TECHNICIAN_SPECIALTIES = Object.values(TechnicianSpecialty);

export const SPECIALTY_TO_CATEGORIES: Record<
	TechnicianSpecialty,
	readonly FaultCategory[]
> = {
	[TechnicianSpecialty.ELECTRICAL]: [FaultCategory.ELECTRICAL],
	[TechnicianSpecialty.PLUMBING]: [FaultCategory.PLUMBING],
	[TechnicianSpecialty.HVAC]: [FaultCategory.AC],
	[TechnicianSpecialty.COMPUTER]: [FaultCategory.COMPUTER],
	[TechnicianSpecialty.CLEANING]: [],
	[TechnicianSpecialty.GARDENING]: [],
	[TechnicianSpecialty.GENERAL]: FAULT_CATEGORIES,
};

export function getMatchingCategories(specialties: string[] = []): string[] {
	const matching = new Set<string>();
	for (const spec of specialties) {
		const categories = SPECIALTY_TO_CATEGORIES[spec as TechnicianSpecialty];
		if (categories) {
			for (const category of categories) {
				matching.add(category);
			}
		}
	}
	return Array.from(matching);
}

export const Campus = {
	CUCSUR_AUTLAN: 'CUCSUR_AUTLAN',
	CUCSUR_ANONAS: 'CUCSUR_ANONAS',
	CUCSUR_EL_GRULLO: 'CUCSUR_EL_GRULLO',
	CUCSUR_POSGRADOS: 'CUCSUR_POSGRADOS',
	CASA_UNIVERSITARIA_AUTLAN: 'CASA_UNIVERSITARIA_AUTLAN',
	CAMPO_TORTUGUERO: 'CAMPO_TORTUGUERO',
	LAS_URRACAS: 'LAS_URRACAS',
	CUCSUR_ZONAS_COSTERAS: 'CUCSUR_ZONAS_COSTERAS',
} as const;
export type Campus = (typeof Campus)[keyof typeof Campus];
export const CAMPUSES = Object.values(Campus);
