import axiosClient from './axiosClient';

export async function getSteganographyStatus() {
  const { data } = await axiosClient.get('/api/steganography/status');
  return data;
}

export async function inspectCoverCapacity(file) {
  const formData = new FormData();
  formData.append('cover_image', file);
  const { data } = await axiosClient.post('/api/steganography/capacity', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function embedStegoPayload({
  coverFile,
  message = '',
  evidenceId = '',
  passphrase = '',
  outputFormat = 'png',
}) {
  const formData = new FormData();
  formData.append('cover_image', coverFile);
  if (message) formData.append('message', message);
  if (evidenceId) formData.append('evidence_id', evidenceId);
  if (passphrase) formData.append('passphrase', passphrase);
  formData.append('output_format', outputFormat);

  const { data } = await axiosClient.post('/api/steganography/embed', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data;
}

export async function extractStegoPayload({ stegoFile, passphrase = '' }) {
  const formData = new FormData();
  formData.append('stego_image', stegoFile);
  if (passphrase) formData.append('passphrase', passphrase);

  const { data } = await axiosClient.post('/api/steganography/extract', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data;
}
