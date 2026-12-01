import type { Prescription, PrescriptionStatus } from "@/types";
import { apiClient } from "./client";

export async function uploadPrescription(file: File) {
  const form = new FormData();
  form.append("image", file);
  return (await apiClient.post<{ id: number; status: PrescriptionStatus }>("/prescriptions", form)).data;
}

export const getPrescription = async (id: number) => (await apiClient.get<Prescription>(`/prescriptions/${id}`)).data;

export const listPrescriptions = async () =>
  (await apiClient.get<{ items: { id: number; status: PrescriptionStatus; createdAt: string }[] }>("/prescriptions")).data.items;

export const setItemMedicine = async (prescriptionId: number, itemId: number, medicineId: number) =>
  (await apiClient.patch<Prescription>(`/prescriptions/${prescriptionId}/items/${itemId}`, { medicineId })).data;
