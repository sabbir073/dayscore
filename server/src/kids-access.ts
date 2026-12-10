/**
 * Who may open a child's record (Phase 3 Part 6.4): the parent who made the profile, the family owner,
 * or a family adult the owner allowed (`permissions.children`). Never teens, never other families.
 */
export function childAccessFor(
  uid: string,
  child: { id: string; parentUserId: string },
  family: { child: { role: string; childId?: string | null } | null; me: { role: string; userId?: string | null; permissions?: any } } | null,
) {
  if (child.parentUserId === uid) return true;
  if (!family?.child || family.child.childId !== child.id) return false;
  if (family.me.userId !== uid) return false;
  if (family.me.role === 'OWNER') return true;
  return family.me.role === 'ADULT' && (family.me.permissions as any)?.children === true;
}
