import type { AuthUser } from "@/types";
import { useAuthStore } from "@/store/authStore";
import { apiClient, errorMessage } from "./client";

interface AuthResponse {
  user: AuthUser;
  tokens: { accessToken: string; refreshToken: string };
}

async function session(path: string, body: object, fallback: string): Promise<AuthResponse> {
  try {
    return (await apiClient.post<AuthResponse>(path, body)).data;
  } catch (error) {
    throw new Error(errorMessage(error, fallback));
  }
}

export const loginUser = (values: { email: string; password: string }) => session("/auth/login", values, "Login failed");

export const registerUser = (values: { fullName: string; email: string; password: string }) =>
  session("/auth/register", values, "Registration failed");

export async function logoutUser() {
  const { refreshToken, logout } = useAuthStore.getState();
  logout();
  if (refreshToken) await apiClient.post("/auth/logout", { refreshToken }).catch(() => undefined);
}

export const getMe = async () => (await apiClient.get<{ user: AuthUser }>("/auth/me")).data.user;

export const updateProfile = async (change: { fullName?: string; phone?: string; notifyChannels?: string[] }) =>
  (await apiClient.patch<{ user: AuthUser }>("/auth/me", change)).data.user;

export const changePassword = async (currentPassword: string, newPassword: string) => {
  await apiClient.post("/auth/password", { currentPassword, newPassword });
};
