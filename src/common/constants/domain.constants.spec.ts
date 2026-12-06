import {
	FaultCategory,
	TechnicianSpecialty,
	getMatchingCategories,
} from './domain.constants';

describe('domain.constants - getMatchingCategories', () => {
	it('should return empty array when no specialties provided', () => {
		expect(getMatchingCategories([])).toEqual([]);
		expect(getMatchingCategories(undefined)).toEqual([]);
	});

	it('should return correct fault categories for a single specialty', () => {
		expect(getMatchingCategories([TechnicianSpecialty.ELECTRICAL])).toEqual(
			[FaultCategory.ELECTRICAL],
		);
		expect(getMatchingCategories([TechnicianSpecialty.HVAC])).toEqual([
			FaultCategory.AC,
		]);
		expect(getMatchingCategories([TechnicianSpecialty.PLUMBING])).toEqual([
			FaultCategory.PLUMBING,
		]);
		expect(getMatchingCategories([TechnicianSpecialty.COMPUTER])).toEqual([
			FaultCategory.COMPUTER,
		]);
	});

	it('should deduplicate and merge categories for multiple specialties', () => {
		const matches = getMatchingCategories([
			TechnicianSpecialty.ELECTRICAL,
			TechnicianSpecialty.HVAC,
		]);
		expect(matches).toHaveLength(2);
		expect(matches).toContain(FaultCategory.ELECTRICAL);
		expect(matches).toContain(FaultCategory.AC);
	});

	it('should return all fault categories when GENERAL is included', () => {
		const matches = getMatchingCategories([
			TechnicianSpecialty.ELECTRICAL,
			TechnicianSpecialty.GENERAL,
		]);
		expect(matches).toEqual(
			expect.arrayContaining([
				FaultCategory.ELECTRICAL,
				FaultCategory.PLUMBING,
				FaultCategory.AC,
				FaultCategory.COMPUTER,
				FaultCategory.FURNITURE,
				FaultCategory.OTHER,
			]),
		);
	});
});
