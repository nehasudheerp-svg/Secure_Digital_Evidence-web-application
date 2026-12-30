import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'dep_access_token';
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
});

// Attach JWT Bearer token to every outgoing request when present
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Notify AuthContext when an authenticated request receives HTTP 401
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/api/auth/login') || requestUrl.includes('/api/auth/register');

    if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('dep:unauthorized'));
    }
    return Promise.reject(error);
  },
);

/**
 * Extract a user-friendly error message from FastAPI error responses.
 */
export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  if (!error.response) {
    return 'Unable to reach the backend server. Ensure FastAPI is running at ' + API_BASE_URL + '.';
  }
  const data = error.response.data;
  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error;
  }
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data?.details) && data.details.length > 0) {
    const first = data.details[0];
    const field = Array.isArray(first?.loc) ? first.loc[first.loc.length - 1] : '';
    const msg = first?.msg || fallback;
    return field ? `${field}: ${msg}` : msg;
  }
  return fallback;
}

export default axiosClient;
