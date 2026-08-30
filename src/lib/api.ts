const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const configuredBackendUrl = import.meta.env.DEV ? import.meta.env.VITE_BACKEND_URL?.trim() : '';

export const API_BASE_URL = configuredBackendUrl ? trimTrailingSlash(configuredBackendUrl) : '';

/** Local `npm run dev` Express — not Vercel, not a remote VITE_BACKEND_URL. */
export const isLocalDevApi = () => Boolean(import.meta.env.DEV) && !configuredBackendUrl;

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

