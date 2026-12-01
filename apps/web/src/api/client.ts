import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "@/store/authStore";

export const API_BASE = import.meta.env.VITE_API_URL ?? "/api/v1";

export const apiClient = axios.create({ baseURL: API_BASE, timeout: 30_000 });

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string> | null = null;

// Refresh tokens work once, so every request that fails at the same moment shares one refresh call.
function refreshSession(): Promise<string> {
  refreshing ??= (async () => {
    const { refreshToken } = useAuthStore.getState();
    if (!refreshToken) throw new Error("Not signed in");
    const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
    useAuthStore.getState().setTokens(data.tokens);
    useAuthStore.getState().setUser(data.user);
    return data.tokens.accessToken as string;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

apiClient.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  const isAuthCall = /\/auth\/(login|register|refresh|logout)/.test(config?.url ?? "");
  if (error.response?.status !== 401 || !config || config.retried || isAuthCall) throw error;
  config.retried = true;
  try {
    config.headers.Authorization = `Bearer ${await refreshSession()}`;
  } catch {
    useAuthStore.getState().logout();
    throw error;
  }
  return apiClient(config);
});

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: string; issues?: { message: string }[] } | undefined;
    if (data?.issues?.length) return data.issues.map((i) => i.message).join(". ");
    if (data?.message) return data.message;
    if (!error.response) return "Cannot reach the server. Is the backend running?";
  }
  return fallback;
}
