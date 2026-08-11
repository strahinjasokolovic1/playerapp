const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim();

export const API_BASE_URL = configuredBackendUrl ? trimTrailingSlash(configuredBackendUrl) : '';

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

