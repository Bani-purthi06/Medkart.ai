import type { Role } from '@medcompare/shared-types';

export type Permission =
  | 'compare:read'
  | 'prescription:write'
  | 'watchlist:manage'
  | 'refill:manage'
  | 'org:read'
  | 'admin:manage';

const CUSTOMER: Permission[] = ['compare:read', 'prescription:write', 'watchlist:manage', 'refill:manage'];

const PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  customer: new Set(CUSTOMER),
  org_admin: new Set<Permission>([...CUSTOMER, 'org:read']),
  platform_admin: new Set<Permission>([...CUSTOMER, 'org:read', 'admin:manage'])
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role]?.has(permission) ?? false;
}

export function hasRole(role: Role, allowed: readonly Role[]): boolean {
  return allowed.includes(role);
}
