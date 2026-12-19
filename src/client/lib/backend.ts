const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '') ?? '';

/** Build an API URL that uses same-origin routes locally and the configured backend in production. */
export function backendUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${configuredApiUrl}${normalizedPath}`;
}

/** An empty URL keeps Socket.IO on the current origin during local development. */
export const socketServerUrl = import.meta.env.VITE_SOCKET_URL?.trim() || undefined;
