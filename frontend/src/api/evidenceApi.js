import axiosClient from './axiosClient';

export async function getDashboardStats() {
  const { data } = await axiosClient.get('/api/evidence/dashboard');
  return data;
}

export async function listEvidence(params = {}) {
  const cleanParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      cleanParams[key] = value;
    }
  });
  const { data } = await axiosClient.get('/api/evidence/', { params: cleanParams });
  return data;
}

export async function uploadEvidenceFile(file, metadata = {}, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);
  if (metadata.description?.trim()) {
    formData.append('description', metadata.description.trim());
  }
  if (metadata.case_number?.trim()) {
    formData.append('case_number', metadata.case_number.trim());
  }
  if (metadata.category?.trim()) {
    formData.append('category', metadata.category.trim().toLowerCase());
  }

  const { data } = await axiosClient.post('/api/evidence/upload', formData, {
    timeout: 180000, // allow up to 100 MB uploads safely
    onUploadProgress: (event) => {
      if (typeof onUploadProgress === 'function' && event.total) {
        const percent = Math.min(100, Math.round((event.loaded * 100) / event.total));
        onUploadProgress(percent);
      }
    },
  });
  return data;
}

export async function getEvidenceDetail(evidenceId) {
  const { data } = await axiosClient.get(`/api/evidence/${encodeURIComponent(evidenceId)}`);
  return data;
}

export async function downloadEvidenceFile(evidenceId, fallbackFilename = 'evidence') {
  const response = await axiosClient.get(
    `/api/evidence/${encodeURIComponent(evidenceId)}/download`,
    {
      responseType: 'blob',
      timeout: 180000,
    },
  );

  let filename = fallbackFilename;
  const disposition = response.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (match && match[1]) {
    filename = decodeURIComponent(match[1].trim());
  }

  const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);

  return filename;
}

export async function deleteEvidence(evidenceId) {
  const { data } = await axiosClient.delete(`/api/evidence/${encodeURIComponent(evidenceId)}`);
  return data;
}
