import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { administrators } from '../db/schema.ts';
import { hashPassword } from './auth.ts';

interface SeedAdminSpec {
  username: string;
  displayName: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN';
  passwords: string[];
}

const DEFAULT_ADMIN_ROSTER: SeedAdminSpec[] = [
  // Category 1: SUPER ADMINS (full unrestricted control)
  {
    username: 'tanaygiriya',
    displayName: 'Tanay Giriya',
    email: 'tanaygiriya@chronosphere.mva',
    role: 'SUPER_ADMIN',
    passwords: ['tanaygiriya@27052010'],
  },
  {
    username: 'nimishamehra',
    displayName: 'Nimisha Mehra',
    email: 'nimishamehra@chronosphere.mva',
    role: 'SUPER_ADMIN',
    passwords: ['nimishamehra@15122009'],
  },
  {
    username: 'aviralsultaniya',
    displayName: 'Aviral Sultaniya',
    email: 'aviralsultaniya@chronosphere.mva',
    role: 'SUPER_ADMIN',
    passwords: ['aviralsultaniya@04092011', 'Admin2203'],
  },

  // Category 2: ADMINS (standard dashboard powers; no X-Ray, no password changes, no admin management)
  {
    username: 'akhandsahu',
    displayName: 'Akhand Sahu',
    email: 'akhandsahu@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['akhandsahu@chrono2026'],
  },
  {
    username: 'manansulya',
    displayName: 'Manan Sulya',
    email: 'manansulya@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['manansulya@chrono2026'],
  },
  {
    username: 'samratsuman',
    displayName: 'Samrat Suman',
    email: 'samratsuman@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['samratsuman@chrono2026'],
  },
  {
    username: 'adityamandloi',
    displayName: 'Aditya Mandloi',
    email: 'adityamandloi@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['adityamandloi@chrono2026'],
  },
  {
    username: 'anvipaliwal',
    displayName: 'Anvi Paliwal',
    email: 'anvipaliwal@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['anvipaliwal@chrono2026'],
  },
  {
    username: 'meharkaurbatra',
    displayName: 'Mehar Kaur Batra',
    email: 'meharkaurbatra@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['meharkaurbatra@chrono2026'],
  },
  {
    username: 'ananyasharma',
    displayName: 'Ananya Sharma',
    email: 'ananyasharma@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['ananyasharma@chrono2026'],
  },
  {
    username: 'anvirawat',
    displayName: 'Anvi Rawat',
    email: 'anvirawat@chronosphere.mva',
    role: 'ADMIN',
    passwords: ['anvirawat@chrono2026'],
  },
];

let rosterSeedPromise: Promise<void> | null = null;

function resolveAdminRosterSpecs(): { specs: SeedAdminSpec[]; usingDefaults: boolean } {
  const rawOverride = (process.env.ADMIN_ROSTER_JSON || '').trim();
  if (rawOverride) {
    try {
      const parsed = JSON.parse(rawOverride);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid: SeedAdminSpec[] = [];
        for (const item of parsed) {
          if (
            item &&
            typeof item.username === 'string' &&
            typeof item.displayName === 'string' &&
            typeof item.email === 'string' &&
            (item.role === 'SUPER_ADMIN' || item.role === 'ADMIN') &&
            Array.isArray(item.passwords) &&
            item.passwords.length > 0 &&
            item.passwords.every((p: unknown) => typeof p === 'string' && p.length >= 6)
          ) {
            valid.push({
              username: item.username.trim().toLowerCase(),
              displayName: item.displayName.trim(),
              email: item.email.trim().toLowerCase(),
              role: item.role,
              passwords: item.passwords,
            });
          }
        }
        if (valid.length > 0) {
          return { specs: valid, usingDefaults: false };
        }
      }
      console.warn('[SECURITY] ADMIN_ROSTER_JSON was set but contained no valid entries; falling back to default roster.');
    } catch {
      console.warn('[SECURITY] ADMIN_ROSTER_JSON is not valid JSON; falling back to default roster.');
    }
  }
  return { specs: DEFAULT_ADMIN_ROSTER, usingDefaults: true };
}

/**
 * Ensures all official SUPER_ADMIN and ADMIN accounts exist in PostgreSQL with
 * salted scrypt password hashes. Preserves any additional passwords later added
 * by a Super Admin while guaranteeing the configured roster credentials work.
 */
export async function ensureAdminRosterSeeded(): Promise<void> {
  if (!rosterSeedPromise) {
    rosterSeedPromise = (async () => {
      try {
        const { specs, usingDefaults } = resolveAdminRosterSpecs();
        if (usingDefaults && process.env.NODE_ENV === 'production') {
          console.warn(
            '[SECURITY] Seeding administrators from default roster in src/server/adminRoster.ts. ' +
              'Set ADMIN_ROSTER_JSON or rotate all administrator passwords via the Admin Team panel before publishing.'
          );
        }

        await withDbRetry(async () => {
          for (const spec of specs) {
            const username = spec.username.toLowerCase();
            const uid = `local:${username}`;
            const existing = await db
              .select()
              .from(administrators)
              .where(eq(administrators.username, username))
              .limit(1);

            if (!existing.length) {
              const combinedHash = spec.passwords.map((pw) => hashPassword(pw)).join('|');
              await db
                .insert(administrators)
                .values({
                  uid,
                  username,
                  email: spec.email,
                  displayName: spec.displayName,
                  passwordHash: combinedHash,
                  role: spec.role,
                })
                .onConflictDoNothing();
            } else if (!existing[0].passwordHash) {
              const combinedHash = spec.passwords.map((pw) => hashPassword(pw)).join('|');
              await db
                .update(administrators)
                .set({ passwordHash: combinedHash })
                .where(eq(administrators.id, existing[0].id));
            }
          }
        });
      } catch (err) {
        rosterSeedPromise = null;
        throw err;
      }
    })();
  }
  return rosterSeedPromise;
}
