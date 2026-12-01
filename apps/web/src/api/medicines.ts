import type { ConsultResult, DrugInteraction, Medicine, MedicineDetail } from "@/types";
import { apiClient } from "./client";

export async function searchMedicines(query: string, filters: { form?: string; inStock?: boolean; track?: boolean } = {}) {
  const { data } = await apiClient.get<{ items: Medicine[]; suggestions: { medicineId: number; text: string }[] }>("/medicines", {
    params: {
      q: query.trim(),
      form: filters.form && filters.form !== "all" ? filters.form : undefined,
      inStock: filters.inStock ? "true" : undefined,
      track: filters.track === false ? "false" : undefined,
    },
  });
  return data;
}

export const getMedicine = async (id: number) => (await apiClient.get<MedicineDetail>(`/medicines/${id}`)).data;

export const trackClick = async (medicineId: number, platformId: number) =>
  (await apiClient.post<{ url: string | null }>("/track/click", { medicineId, platformId })).data.url;

export const checkInteractions = async (names: string[]) =>
  (
    await apiClient.post<{
      interactions: DrugInteraction[];
      checked: { id: number; medicineName: string }[];
      unresolved: { input: string; suggestion: string | null }[];
      disclaimer: string;
    }>("/interactions/check", { names })
  ).data;

export const searchCondition = async (input: {
  symptoms: string;
  age: number;
  durationDays?: number;
  pregnantOrBreastfeeding?: boolean;
}) => (await apiClient.post<ConsultResult>("/condition/search", input)).data;
