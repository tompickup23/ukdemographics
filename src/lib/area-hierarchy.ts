import { countyCouncilOf } from "./areas/registry";

// Adult social care and SEND are upper-tier services. For an E07 non-metropolitan district,
// return the county council (E10) that delivers them, from the area registry. All other
// code prefixes (E06 unitary, E08 met district, E09 London borough, E10 county, W06 Welsh
// unitary) deliver ASC/SEND themselves and need no fallback.
export function getParentUtla(
  areaCode: string,
): { countyCode: string; countyName: string } | null {
  if (!areaCode.startsWith("E07")) return null;
  return countyCouncilOf(areaCode);
}

export function isDistrict(areaCode: string): boolean {
  return areaCode.startsWith("E07");
}
