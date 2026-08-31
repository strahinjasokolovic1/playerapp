const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim() || '';

export const API_BASE_URL = configuredBackendUrl ? trimTrailingSlash(configuredBackendUrl) : '';

/** Local `npm run dev` Express — not Vercel, not a remote VITE_BACKEND_URL. */
export const isLocalDevApi = () => Boolean(import.meta.env.DEV) && !configuredBackendUrl;

/** Local Express or a remote Express host (e.g. Oracle) via VITE_BACKEND_URL. */
export const hasExpressApi = () => isLocalDevApi() || Boolean(API_BASE_URL);

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};
