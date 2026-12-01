import type { AlertEvent, Refill, WatchlistItem } from "@/types";
import { apiClient } from "./client";

export const getWatchlist = async () => (await apiClient.get<{ items: WatchlistItem[] }>("/watchlist")).data.items;
export const addToWatchlist = async (medicineId: number, targetPrice: number) => {
  await apiClient.post("/watchlist", { medicineId, targetPrice });
};
export const updateTarget = async (id: number, targetPrice: number) => {
  await apiClient.patch(`/watchlist/${id}`, { targetPrice });
};
export const removeFromWatchlist = async (id: number) => {
  await apiClient.delete(`/watchlist/${id}`);
};

export const getAlerts = async () => (await apiClient.get<{ items: AlertEvent[] }>("/alerts")).data.items;
export const markAlertRead = async (id: number) => {
  await apiClient.post(`/alerts/${id}/read`);
};

export const getRefills = async () => (await apiClient.get<{ items: Refill[] }>("/refills")).data.items;
export const saveRefill = async (input: { medicineId: number; intervalDays: number; nextReminderOn: string }) => {
  await apiClient.post("/refills", input);
};
export const updateRefill = async (id: number, change: { isActive?: boolean }) => {
  await apiClient.patch(`/refills/${id}`, change);
};
export const deleteRefill = async (id: number) => {
  await apiClient.delete(`/refills/${id}`);
};
