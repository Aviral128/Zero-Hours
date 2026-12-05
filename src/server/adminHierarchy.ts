/**
 * Internal administrator hierarchy and account protection rules.
 * Server-side enforcement only; never advertise privileged accounts in UI copy.
 */

export interface AdminIdentityLike {
  id?: number;
  username?: string | null;
  email?: string | null;
  displayName?: string | null;
  role?: string | null;
}

function norm(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normCompact(value: string | null | undefined): string {
  return norm(value).replace(/[^a-z0-9]/g, '');
}

export function isPrimarySovereign(admin: AdminIdentityLike | null | undefined): boolean {
  if (!admin) return false;
  const u = normCompact(admin.username);
  const d = norm(admin.displayName);
  const e = norm(admin.email);
  return (
    u === 'aviralsultaniya' ||
    d === 'aviral sultaniya' ||
    e.startsWith('aviralsultaniya@')
  );
}

export function isCoSovereign(admin: AdminIdentityLike | null | undefined): boolean {
  if (!admin) return false;
  const u = normCompact(admin.username);
  const d = norm(admin.displayName);
  const e = norm(admin.email);
  return (
    u === 'ridhimabaghel' ||
    d === 'ridhima baghel' ||
    e.startsWith('ridhimabaghel@')
  );
}

export function hasSovereignPowers(admin: AdminIdentityLike | null | undefined): boolean {
  return isPrimarySovereign(admin) || isCoSovereign(admin);
}

export type AdminMutationKind = 'UPDATE' | 'DEMOTE' | 'DELETE' | 'PASSWORD' | 'REVOKE_SESSIONS';

export function canManageAdminTarget(
  actor: AdminIdentityLike | null | undefined,
  target: AdminIdentityLike | null | undefined,
  kind: AdminMutationKind = 'UPDATE'
): { allowed: boolean; error?: string } {
  if (!actor || !target) {
    return { allowed: false, error: 'Action not permitted.' };
  }

  const actorIsPrimary = isPrimarySovereign(actor);
  const targetIsPrimary = isPrimarySovereign(target);
  const targetIsCo = isCoSovereign(target);
  const sameAccount =
    (actor.id !== undefined && target.id !== undefined && actor.id === target.id) ||
    (Boolean(actor.username) && normCompact(actor.username) === normCompact(target.username));

  // Primary account is unconditionally protected from demotion, deletion, or external modification
  if (targetIsPrimary) {
    if (kind === 'DEMOTE' || kind === 'DELETE') {
      return { allowed: false, error: 'This S Admin account cannot be demoted or removed.' };
    }
    if (!actorIsPrimary) {
      return { allowed: false, error: 'Action not permitted for this administrator account.' };
    }
    return { allowed: true };
  }

  // Co-sovereign account is protected from everyone except the primary account (and self non-destructive edits)
  if (targetIsCo) {
    if (actorIsPrimary) {
      return { allowed: true };
    }
    if (sameAccount && kind !== 'DEMOTE' && kind !== 'DELETE') {
      return { allowed: true };
    }
    return { allowed: false, error: 'Action not permitted for this administrator account.' };
  }

  return { allowed: true };
}

/**
 * Sorts administrator accounts so all S Admins (SUPER_ADMIN) appear strictly above standard Admins.
 */
export function sortAdminTeam<T extends { role: string; displayName: string; id: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const aTier = a.role === 'SUPER_ADMIN' ? 0 : 1;
    const bTier = b.role === 'SUPER_ADMIN' ? 0 : 1;
    if (aTier !== bTier) return aTier - bTier;
    const nameCmp = a.displayName.localeCompare(b.displayName);
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });
}
