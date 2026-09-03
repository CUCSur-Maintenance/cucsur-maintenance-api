import {
	FaultType,
	TechnicianSpecialty,
	getMatchingFaultTypes,
	SPECIALTY_TO_FAULT_TYPES,
} from './domain.constants';

describe('domain.constants - getMatchingFaultTypes', () => {
	it('should return empty array when no specialties provided', () => {
		expect(getMatchingFaultTypes([])).toEqual([]);
		expect(getMatchingFaultTypes(undefined)).toEqual([]);
	});

	it('should return correct fault types for a single specialty', () => {
		expect(getMatchingFaultTypes([TechnicianSpecialty.ELECTRICAL])).toEqual(
			[FaultType.ELECTRICAL],
		);
		expect(getMatchingFaultTypes([TechnicianSpecialty.HVAC])).toEqual([
			FaultType.AC,
		]);
		expect(getMatchingFaultTypes([TechnicianSpecialty.PLUMBING])).toEqual([
			FaultType.PLUMBING,
		]);
		expect(getMatchingFaultTypes([TechnicianSpecialty.COMPUTER])).toEqual([
			FaultType.COMPUTER,
		]);
	});

	it('should deduplicate and merge fault types for multiple specialties', () => {
		const matches = getMatchingFaultTypes([
			TechnicianSpecialty.ELECTRICAL,
			TechnicianSpecialty.HVAC,
		]);
		expect(matches).toHaveLength(2);
		expect(matches).toContain(FaultType.ELECTRICAL);
		expect(matches).toContain(FaultType.AC);
	});

	it('should return all fault types when GENERAL is included', () => {
		const matches = getMatchingFaultTypes([
			TechnicianSpecialty.ELECTRICAL,
			TechnicianSpecialty.GENERAL,
		]);
		expect(matches).toEqual(
			expect.arrayContaining([
				FaultType.ELECTRICAL,
				FaultType.PLUMBING,
				FaultType.AC,
				FaultType.COMPUTER,
				FaultType.FURNITURE,
				FaultType.OTHER,
			]),
		);
	});
});
