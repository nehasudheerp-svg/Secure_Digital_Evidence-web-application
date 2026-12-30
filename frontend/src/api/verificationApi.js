import axiosClient from './axiosClient';

export async function verifyUploadedCopy(evidenceId, file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await axiosClient.post(
    `/api/verification/verify/${encodeURIComponent(evidenceId)}`,
    formData,
    {
      timeout: 180000,
      onUploadProgress: (event) => {
        if (typeof onUploadProgress === 'function' && event.total) {
          onUploadProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)));
        }
      },
    },
  );
  return data;
}

export async function verifyStoredOriginal(evidenceId) {
  const { data } = await axiosClient.post(
    `/api/verification/verify-original/${encodeURIComponent(evidenceId)}`,
    null,
    { timeout: 180000 },
  );
  return data;
}

export async function getVerificationHistory(evidenceId, params = {}) {
  const { data } = await axiosClient.get(
    `/api/verification/history/${encodeURIComponent(evidenceId)}`,
    { params },
  );
  return data;
}

export async function getEvidenceCustody(evidenceId) {
  const { data } = await axiosClient.get(
    `/api/evidence/${encodeURIComponent(evidenceId)}/custody`,
  );
  return data;
}

export async function getTransferRecipients() {
  const { data } = await axiosClient.get('/api/auth/recipients');
  return data;
}

export async function transferEvidenceCustody(evidenceId, payload) {
  const { data } = await axiosClient.post(
    `/api/evidence/${encodeURIComponent(evidenceId)}/transfer`,
    payload,
  );
  return data;
}
