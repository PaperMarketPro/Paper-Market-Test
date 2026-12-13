/// <reference types="vite/client" />

/**
 * Paper Market Pro - Configuration & Service Environment Resolvers
 */

export const getBackendBaseUrl = (): string => {
  const metaEnv = (import.meta as any).env;
  if (metaEnv?.VITE_BACKEND_URL) {
    return metaEnv.VITE_BACKEND_URL.replace(/\/$/, '');
  }
  return '';
};

export const getApiUrl = (endpoint: string): string => {
  const base = getBackendBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return base ? `${base}${cleanEndpoint}` : cleanEndpoint;
};

export const isDirectWsSupported = (): boolean => {
  const metaEnv = (import.meta as any).env;
  if (metaEnv?.VITE_WS_URL) return true;
  const base = getBackendBaseUrl();
  if (base && !base.includes('vercel.app')) return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Vercel serverless functions do not support persistent stateful WebSockets on /api/ws
    if (host.endsWith('.vercel.app')) {
      return false;
    }
  }
  return true;
};

export const getWsUrl = (): string | null => {
  const metaEnv = (import.meta as any).env;
  if (metaEnv?.VITE_WS_URL) {
    return metaEnv.VITE_WS_URL;
  }
  const base = getBackendBaseUrl();
  if (base) {
    if (base.includes('vercel.app')) {
      return null;
    }
    const wsProto = base.startsWith('https') ? 'wss:' : 'ws:';
    const host = base.replace(/^https?:\/\//, '').replace(/\/$/, '');
    return `${wsProto}//${host}/api/ws`;
  }
  if (typeof window !== 'undefined') {
    if (window.location.hostname.endsWith('.vercel.app')) {
      return null; // Vercel deployment without external WS URL -> fallback to adaptive polling
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/api/ws`;
  }
  return 'ws://localhost:3000/api/ws';
};
