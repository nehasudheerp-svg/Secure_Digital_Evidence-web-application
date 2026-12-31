import axiosClient from './axiosClient';

export async function getSystemSettings() {
  const { data } = await axiosClient.get('/api/admin/settings');
  return data;
}

export async function getRecentAuditLogs(limit = 30) {
  const { data } = await axiosClient.get('/api/admin/settings/audit-logs', {
    params: { limit },
  });
  return data;
}
