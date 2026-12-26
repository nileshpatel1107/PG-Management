// Production uses the same host as the SPA. Vite development runs separately.
export const JWT_HOST_API = (import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:5000/api" : "/api")).replace(/\/+$/, "");
