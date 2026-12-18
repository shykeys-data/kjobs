/**
 * Back-office roles, highest first. Each role can do everything the roles below it can,
 * plus its own permissions. Nobody can give a role above their own.
 */
export const STAFF_ROLES = ['owner', 'admin', 'moderator', 'editor', 'viewer'] as const;
export type StaffRoleName = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_INFO: Record<StaffRoleName, { label: string; summary: string }> = {
  owner: { label: 'Owner', summary: 'Everything, including other owners and site settings.' },
  admin: { label: 'Admin', summary: 'Runs the site: sources, team (below owner), audit log, plus all moderation and editing.' },
  moderator: { label: 'Moderator', summary: 'Approves, rejects, closes and edits jobs; handles reports.' },
  editor: { label: 'Editor', summary: 'Edits job details and company feeds; verifies companies. Cannot approve or reject.' },
  viewer: { label: 'Viewer', summary: 'Read-only: sees every page of the back office, changes nothing.' },
};

export const PERMISSIONS = {
  /** See the back office. */
  view: ['owner', 'admin', 'moderator', 'editor', 'viewer'],
  /** Approve, reject, close, reopen jobs; handle reports. */
  moderate: ['owner', 'admin', 'moderator'],
  /** Edit a job's title, category, who can apply. */
  editJobs: ['owner', 'admin', 'moderator', 'editor'],
  /** Company feeds and verification. */
  companies: ['owner', 'admin', 'editor'],
  /** Switch import sources on and off, run them. */
  sources: ['owner', 'admin'],
  /** Invite people, change roles, remove access. */
  team: ['owner', 'admin'],
  /** Read the audit log. */
  audit: ['owner', 'admin'],
} as const satisfies Record<string, readonly StaffRoleName[]>;
export type Permission = keyof typeof PERMISSIONS;

export function isStaffRole(role: string | null | undefined): role is StaffRoleName {
  return (STAFF_ROLES as readonly string[]).includes(role ?? '');
}

/** Higher number, more power. Non-staff roles are 0. */
export function roleRank(role: string | null | undefined): number {
  const i = (STAFF_ROLES as readonly string[]).indexOf(role ?? '');
  return i < 0 ? 0 : STAFF_ROLES.length - i;
}

export function can(role: string | null | undefined, perm: Permission): boolean {
  return isStaffRole(role) && (PERMISSIONS[perm] as readonly string[]).includes(role);
}

export function permissionsOf(role: string | null | undefined): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}

/** Roles this person may hand out: their own and below. Admins cannot make owners. */
export function grantableRoles(role: string | null | undefined): StaffRoleName[] {
  if (!can(role, 'team')) return [];
  return STAFF_ROLES.filter((r) => roleRank(r) <= roleRank(role));
}
