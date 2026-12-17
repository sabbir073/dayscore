/**
 * M52 (Master Part H.5): only what each person needs. A module that the person has no use for yet stays out of the
 * main menu and Home; it is still reachable under "More" so a first medicine or a first trip can be added.
 */
export type NeedFacts = { medicines: number; trips: number; children: boolean; hasFaith: boolean; female: boolean; age: number | null; pregnancyOn: boolean; pregnancyMember: boolean; family: boolean };

/** Routes that move to "More" for this person. */
export function quietRoutes(f: NeedFacts): string[] {
  const out: string[] = [];
  if (!f.medicines) out.push('/health/medicines');
  if (!f.trips) out.push('/trips');
  if (!f.children) out.push('/kids');
  if (!f.hasFaith) out.push('/stories');
  // Pregnancy shows for a woman of 15 to 50, for anyone already in it, and for a family member who joined with a code.
  const mayStart = f.female && (f.age == null || (f.age >= 15 && f.age <= 50));
  if (!(f.pregnancyOn || f.pregnancyMember || mayStart)) out.push('/pregnancy');
  return out;
}
