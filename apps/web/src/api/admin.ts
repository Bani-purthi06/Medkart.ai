import type { AdminUser, Anomaly, Medicine, Organisation, PharmacySource, Report } from "@/types";
import { apiClient } from "./client";

export const getAdminDashboard = async () =>
  (
    await apiClient.get<{
      counts: { medicines: number; activeAccounts: number; openAnomalies: number };
      report: Report;
      anomalies: Anomaly[];
    }>("/admin/dashboard")
  ).data;

export const reviewAnomaly = async (id: number, status: "confirmed" | "dismissed") => {
  await apiClient.patch(`/admin/anomalies/${id}`, { status });
};
export const getAnomalies = async (status: Anomaly["status"]) =>
  (await apiClient.get<{ items: Anomaly[] }>("/admin/anomalies", { params: { status } })).data.items;

export const getCatalog = async () => (await apiClient.get<{ items: Medicine[] }>("/admin/catalog")).data.items;
export const addMedicine = async (input: Record<string, string | boolean | undefined>) => {
  await apiClient.post("/admin/catalog", input);
};

export const getUsers = async (search: string) =>
  (await apiClient.get<{ items: AdminUser[] }>("/admin/users", { params: { search } })).data.items;
export const updateUser = async (id: number, change: { active?: boolean; role?: string; orgId?: number | null }) => {
  await apiClient.patch(`/admin/users/${id}`, change);
};

export const getOrganisations = async () => (await apiClient.get<{ items: Organisation[] }>("/admin/organisations")).data.items;
export const addOrganisation = async (input: { name: string; orgType: string }) => {
  await apiClient.post("/admin/organisations", input);
};

export const getSources = async () =>
  (await apiClient.get<{ items: PharmacySource[]; liveFetchEnabled: boolean }>("/admin/pharmacy-sources")).data;
export const addSource = async (input: { name: string; slug: string; baseUrl: string; fetchMode: string }) => {
  await apiClient.post("/admin/pharmacy-sources", input);
};
export const setSourceEnabled = async (slug: string, enabled: boolean) => {
  await apiClient.patch(`/admin/pharmacy-sources/${slug}`, { enabled });
};

export const getOrgSummary = async (orgId?: number) =>
  (
    await apiClient.get<{ organisation: Organisation; report: Report | null; note: string | null }>("/org/summary", {
      params: { orgId },
    })
  ).data;
