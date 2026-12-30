import axiosClient from './axiosClient';

function parseFilenameFromDisposition(disposition, fallback) {
  if (!disposition) return fallback;
  const utfMatch = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch {
      return utfMatch[1].trim();
    }
  }
  const match = disposition.match(/filename="?([^";\n]+)"?/i);
  return match?.[1]?.trim() || fallback;
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function getReportHistory(limit = 25) {
  const { data } = await axiosClient.get('/api/reports/history', { params: { limit } });
  return data;
}

export async function fetchEvidenceReportJson(evidenceId) {
  const { data } = await axiosClient.get(
    `/api/reports/evidence/${encodeURIComponent(evidenceId)}`,
    { params: { format: 'json' } },
  );
  return data;
}

export async function fetchEvidenceReportPdf(evidenceId) {
  const response = await axiosClient.get(
    `/api/reports/evidence/${encodeURIComponent(evidenceId)}`,
    {
      params: { format: 'pdf' },
      responseType: 'blob',
      timeout: 60000,
    },
  );
  const filename = parseFilenameFromDisposition(
    response.headers?.['content-disposition'],
    `evidence_report_${evidenceId}.pdf`,
  );
  return { blob: response.data, filename };
}

export async function fetchCustodyReportJson(evidenceId) {
  const { data } = await axiosClient.get(
    `/api/reports/chain-of-custody/${encodeURIComponent(evidenceId)}`,
    { params: { format: 'json' } },
  );
  return data;
}

export async function fetchCustodyReportPdf(evidenceId) {
  const response = await axiosClient.get(
    `/api/reports/chain-of-custody/${encodeURIComponent(evidenceId)}`,
    {
      params: { format: 'pdf' },
      responseType: 'blob',
      timeout: 60000,
    },
  );
  const filename = parseFilenameFromDisposition(
    response.headers?.['content-disposition'],
    `custody_report_${evidenceId}.pdf`,
  );
  return { blob: response.data, filename };
}

export async function fetchCaseReportJson(caseId) {
  const { data } = await axiosClient.get(
    `/api/reports/case/${encodeURIComponent(caseId)}`,
    { params: { format: 'json' } },
  );
  return data;
}

export async function fetchCaseReportPdf(caseId) {
  const response = await axiosClient.get(
    `/api/reports/case/${encodeURIComponent(caseId)}`,
    {
      params: { format: 'pdf' },
      responseType: 'blob',
      timeout: 60000,
    },
  );
  const filename = parseFilenameFromDisposition(
    response.headers?.['content-disposition'],
    `case_report_${caseId}.pdf`,
  );
  return { blob: response.data, filename };
}
