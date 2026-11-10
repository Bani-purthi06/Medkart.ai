import type { Medicine, Platform, Salt } from '@medcompare/shared-types';

import { dbPool } from '../migrations-client/connection';

export interface MatchCandidate {
  medicineId: number;
  text: string;
}

export async function listMatchCandidates(): Promise<MatchCandidate[]> {
  const result = await dbPool.query(
    `SELECT id AS medicine_id, medicine_name AS text FROM medicines
     UNION SELECT id, brand_name FROM medicines
     UNION SELECT medicine_id, alias FROM medicine_aliases`
  );
  return result.rows.map((row) => ({ medicineId: Number(row.medicine_id), text: String(row.text) }));
}

export async function getMedicineById(id: number): Promise<Medicine | null> {
  const result = await dbPool.query('SELECT * FROM medicines WHERE id = $1', [id]);
  if (result.rowCount === 0) return null;
  const row = result.rows[0];
  return {
    id: Number(row.id),
    medicineName: String(row.medicine_name),
    brandName: String(row.brand_name),
    saltId: row.salt_id === null ? null : Number(row.salt_id),
    dosageForm: row.dosage_form ? String(row.dosage_form) : undefined,
    strength: row.strength ? String(row.strength) : undefined,
    manufacturer: row.manufacturer ? String(row.manufacturer) : undefined,
    isRxOnly: Boolean(row.is_rx_only),
    useCase: row.use_case ? String(row.use_case) : undefined
  };
}

export async function getSaltsForMedicine(medicineId: number): Promise<Salt[]> {
  const result = await dbPool.query(
    `SELECT s.* FROM salts s JOIN medicine_salt_map m ON m.salt_id = s.id WHERE m.medicine_id = $1 ORDER BY s.salt_name`,
    [medicineId]
  );
  return result.rows.map((row) => ({
    id: Number(row.id),
    saltName: String(row.salt_name),
    saltStrength: row.salt_strength ? String(row.salt_strength) : undefined,
    therapeuticClass: row.therapeutic_class ? String(row.therapeutic_class) : undefined
  }));
}

export async function listPlatforms(): Promise<Platform[]> {
  const result = await dbPool.query('SELECT * FROM platforms ORDER BY id');
  return result.rows.map((row) => ({
    id: Number(row.id),
    platformName: String(row.platform_name),
    platformSlug: String(row.platform_slug),
    baseUrl: row.base_url ? String(row.base_url) : undefined,
    isActive: Boolean(row.is_active)
  }));
}

export async function setPlatformActive(platformSlug: string, isActive: boolean): Promise<boolean> {
  const result = await dbPool.query('UPDATE platforms SET is_active = $1 WHERE platform_slug = $2', [isActive, platformSlug]);
  return (result.rowCount ?? 0) > 0;
}
