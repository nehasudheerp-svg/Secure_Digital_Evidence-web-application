import axiosClient from './axiosClient';

export async function getAdminUserStats() {
  const { data } = await axiosClient.get('/api/admin/users/stats');
  return data;
}

export async function listAdminUsers(params = {}) {
  const { data } = await axiosClient.get('/api/admin/users', { params });
  return data;
}

export async function createAdminUser(payload) {
  const { data } = await axiosClient.post('/api/admin/users', payload);
  return data;
}

export async function updateAdminUser(userId, payload) {
  const { data } = await axiosClient.patch(`/api/admin/users/${userId}`, payload);
  return data;
}

export async function resetAdminUserPassword(userId, newPassword) {
  const { data } = await axiosClient.post(`/api/admin/users/${userId}/reset-password`, {
    new_password: newPassword,
  });
  return data;
}
