const DEFAULT_PLATFORM_ADMIN_EMAIL = 'farhanidrees.digital@gmail.com';

/** The owner's own accounts: always platform admins. PLATFORM_ADMIN_EMAILS adds more. */
const OWNER_EMAILS = [
  'farhanidreesiub@gmail.com',
  'farhanidrees.digital@gmail.com',
  'farhan@finaloutreach.com',
];

function readPlatformAdminEmails(): Set<string> {
  const extra = (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...OWNER_EMAILS, ...extra]);
}

/** First configured platform admin — used as the default owner inbox for site leads. */
export function primaryPlatformAdminEmail(): string {
  const first = process.env.PLATFORM_ADMIN_EMAILS?.split(',').map((e) => e.trim()).find(Boolean);
  return first || DEFAULT_PLATFORM_ADMIN_EMAIL;
}

/** Platform operators who can assign voice lines and run cross-tenant admin APIs. */
export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return readPlatformAdminEmails().has(email.trim().toLowerCase());
}

/** For the admin panel's Management page: built-in owner accounts and the extra ones from env. */
export function platformAdminEmailList(): { owners: string[]; fromEnv: string[] } {
  const owners = [...OWNER_EMAILS];
  const fromEnv = (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e && !owners.includes(e));
  return { owners, fromEnv: [...new Set(fromEnv)] };
}
