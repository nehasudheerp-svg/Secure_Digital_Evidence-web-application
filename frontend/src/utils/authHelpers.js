export const ROLES = {
  USER: 'investigator',
  ADMIN: 'administrator',
};

export function getDashboardPath(role) {
  return role === ROLES.ADMIN ? '/admin/dashboard' : '/user/dashboard';
}

export function formatRoleLabel(role) {
  if (role === ROLES.ADMIN) return 'Administrator';
  if (role === ROLES.USER) return 'User / Investigator';
  return role || 'Unknown';
}
