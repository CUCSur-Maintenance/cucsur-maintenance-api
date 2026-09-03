export const FaultType = {
	ELECTRICAL: 'ELECTRICAL',
	PLUMBING: 'PLUMBING',
	AC: 'AC',
	COMPUTER: 'COMPUTER',
	FURNITURE: 'FURNITURE',
	OTHER: 'OTHER',
} as const;
export type FaultType = (typeof FaultType)[keyof typeof FaultType];
export const FAULT_TYPES = Object.values(FaultType);

export const ServiceType = {
	WATER: 'WATER',
	CLEANING: 'CLEANING',
	SUPPLIES: 'SUPPLIES',
	FURNITURE_LOAN: 'FURNITURE_LOAN',
} as const;
export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];
export const SERVICE_TYPES = Object.values(ServiceType);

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

export const SPECIALTY_TO_FAULT_TYPES: Record<
	TechnicianSpecialty,
	readonly FaultType[]
> = {
	[TechnicianSpecialty.ELECTRICAL]: [FaultType.ELECTRICAL],
	[TechnicianSpecialty.PLUMBING]: [FaultType.PLUMBING],
	[TechnicianSpecialty.HVAC]: [FaultType.AC],
	[TechnicianSpecialty.COMPUTER]: [FaultType.COMPUTER],
	[TechnicianSpecialty.CLEANING]: [],
	[TechnicianSpecialty.GARDENING]: [],
	[TechnicianSpecialty.GENERAL]: FAULT_TYPES,
};

export function getMatchingFaultTypes(specialties: string[] = []): string[] {
	const matching = new Set<string>();
	for (const spec of specialties) {
		const faults = SPECIALTY_TO_FAULT_TYPES[spec as TechnicianSpecialty];
		if (faults) {
			for (const fault of faults) {
				matching.add(fault);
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
