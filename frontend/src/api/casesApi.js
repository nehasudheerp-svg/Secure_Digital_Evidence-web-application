import axiosClient from './axiosClient';

export async function listCases(params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      cleanParams[key] = value;
    }
  });
  const { data } = await axiosClient.get('/api/cases/', { params: cleanParams });
  return data;
}

export async function createCase(payload) {
  const { data } = await axiosClient.post('/api/cases/', payload);
  return data;
}

export async function getCaseDetail(caseId, params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      cleanParams[key] = value;
    }
  });
  const { data } = await axiosClient.get(`/api/cases/${encodeURIComponent(caseId)}`, {
    params: cleanParams,
  });
  return data;
}

export async function updateCase(caseId, payload) {
  const { data } = await axiosClient.patch(`/api/cases/${encodeURIComponent(caseId)}`, payload);
  return data;
}

export async function addCaseMember(caseId, username) {
  const { data } = await axiosClient.post(`/api/cases/${encodeURIComponent(caseId)}/members`, {
    username,
  });
  return data;
}

export async function removeCaseMember(caseId, username) {
  const { data } = await axiosClient.delete(
    `/api/cases/${encodeURIComponent(caseId)}/members/${encodeURIComponent(username)}`,
  );
  return data;
}

export async function transferCaseLeadership(caseId, newLeadUsername) {
  const { data } = await axiosClient.patch(`/api/cases/${encodeURIComponent(caseId)}/lead`, {
    new_lead_username: newLeadUsername,
  });
  return data;
}

export async function uploadCaseEvidenceBatch(
  caseId,
  items,
  { description = '' } = {},
  onUploadProgress,
) {
  const formData = new FormData();
  const categories = [];

  items.forEach((item) => {
    formData.append('files', item.file);
    categories.push(item.category || '');
  });

  formData.append('categories_json', JSON.stringify(categories));
  if (description.trim()) {
    formData.append('description', description.trim());
  }

  const { data } = await axiosClient.post(
    `/api/cases/${encodeURIComponent(caseId)}/evidence`,
    formData,
    {
      timeout: 300000,
      onUploadProgress: (event) => {
        if (typeof onUploadProgress === 'function' && event.total) {
          onUploadProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)));
        }
      },
    },
  );
  return data;
}
