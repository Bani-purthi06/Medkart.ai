import { dbPool } from '../migrations-client/connection';

export interface CatalogEntry {
  id: number;
  medicineName: string;
  brandName: string;
  manufacturer: string | null;
  dosageForm: string | null;
  strength: string | null;
  isRxOnly: boolean;
  useCase: string | null;
  aliases: string[];
  salts: { id: number; saltName: string; saltStrength?: string; therapeuticClass?: string }[];
  prices: { platformId: number; platformSlug: string; platformName: string; mrp: number; sellingPrice: number; packSize: string | null; inStock: boolean }[];
}

// Medicines with salts, aliases and active-platform prices in one query. Pass ids to narrow it.
export async function listCatalog(ids?: number[]): Promise<CatalogEntry[]> {
  const result = await dbPool.query(
    `SELECT m.*,
       COALESCE((SELECT json_agg(a.alias ORDER BY a.alias) FROM medicine_aliases a WHERE a.medicine_id = m.id), '[]') AS aliases,
       COALESCE((SELECT json_agg(json_build_object('id', s.id, 'saltName', s.salt_name, 'saltStrength', s.salt_strength,
                  'therapeuticClass', s.therapeutic_class) ORDER BY s.salt_name)
                 FROM medicine_salt_map sm JOIN salts s ON s.id = sm.salt_id WHERE sm.medicine_id = m.id), '[]') AS salts,
       COALESCE((SELECT json_agg(json_build_object('platformId', pl.id, 'platformSlug', pl.platform_slug, 'platformName', pl.platform_name,
                  'mrp', p.mrp, 'sellingPrice', p.selling_price, 'packSize', p.pack_size, 'inStock', p.in_stock) ORDER BY p.selling_price)
                 FROM prices p JOIN platforms pl ON pl.id = p.platform_id AND pl.is_active WHERE p.medicine_id = m.id), '[]') AS prices
     FROM medicines m ${ids ? 'WHERE m.id = ANY($1::bigint[])' : ''} ORDER BY m.medicine_name`,
    ids ? [ids] : []
  );
  return result.rows.map((row) => ({
    id: Number(row.id),
    medicineName: row.medicine_name,
    brandName: row.brand_name,
    manufacturer: row.manufacturer,
    dosageForm: row.dosage_form,
    strength: row.strength,
    isRxOnly: Boolean(row.is_rx_only),
    useCase: row.use_case,
    aliases: row.aliases,
    salts: row.salts.map((s: Record<string, unknown>) => ({
      id: Number(s.id),
      saltName: String(s.saltName),
      saltStrength: (s.saltStrength as string | null) ?? undefined,
      therapeuticClass: (s.therapeuticClass as string | null) ?? undefined
    })),
    prices: row.prices
  }));
}

export async function createCatalogMedicine(input: {
  medicineName: string;
  brandName: string;
  manufacturer?: string;
  dosageForm: string;
  strength: string;
  saltName: string;
  isRxOnly: boolean;
  useCase?: string;
}): Promise<number> {
  const salt = await dbPool.query(
    `INSERT INTO salts (salt_name) VALUES ($1) ON CONFLICT (salt_name) DO UPDATE SET salt_name = EXCLUDED.salt_name RETURNING id`,
    [input.saltName]
  );
  const medicine = await dbPool.query(
    `INSERT INTO medicines (medicine_name, brand_name, salt_id, dosage_form, strength, manufacturer, is_rx_only, use_case)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [input.medicineName, input.brandName, salt.rows[0].id, input.dosageForm, input.strength, input.manufacturer ?? null, input.isRxOnly, input.useCase ?? null]
  );
  const id = Number(medicine.rows[0].id);
  await dbPool.query('INSERT INTO medicine_salt_map (medicine_id, salt_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, salt.rows[0].id]);
  await dbPool.query('INSERT INTO medicine_aliases (medicine_id, alias) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, input.brandName]);
  return id;
}

export interface Ceiling {
  saltId: number;
  strength: string;
  dosageForm: string;
  ceilingPerUnit: number;
  source: string;
  isSample: boolean;
}

export async function listCeilings(): Promise<Ceiling[]> {
  const result = await dbPool.query('SELECT * FROM nppa_price_ceiling');
  return result.rows.map((r) => ({
    saltId: Number(r.salt_id),
    strength: r.strength,
    dosageForm: r.dosage_form,
    ceilingPerUnit: Number(r.ceiling_per_unit),
    source: r.source,
    isSample: r.is_sample
  }));
}

export interface InteractionRecord {
  id: number;
  saltAId: number;
  saltBId: number;
  saltA: string;
  saltB: string;
  severity: 'low' | 'moderate' | 'high';
  effect: string;
  advice: string;
  source: string;
  isSample: boolean;
}

export async function findInteractions(saltIds: number[]): Promise<InteractionRecord[]> {
  if (saltIds.length < 2) return [];
  const result = await dbPool.query(
    `SELECT d.*, a.salt_name AS salt_a, b.salt_name AS salt_b FROM drug_interactions d
     JOIN salts a ON a.id = d.salt_a_id JOIN salts b ON b.id = d.salt_b_id
     WHERE d.salt_a_id = ANY($1::bigint[]) AND d.salt_b_id = ANY($1::bigint[])`,
    [saltIds]
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    saltAId: Number(r.salt_a_id),
    saltBId: Number(r.salt_b_id),
    saltA: r.salt_a,
    saltB: r.salt_b,
    severity: r.severity,
    effect: r.effect,
    advice: r.advice,
    source: r.source,
    isSample: r.is_sample
  }));
}

export async function listSaltNames(): Promise<string[]> {
  return (await dbPool.query('SELECT salt_name FROM salts')).rows.map((r) => String(r.salt_name));
}

export async function getCachedWarning(interactionId: number, generator: string): Promise<string | null> {
  const result = await dbPool.query('SELECT warning FROM interaction_warnings WHERE interaction_id = $1 AND generator = $2', [interactionId, generator]);
  return result.rows[0]?.warning ?? null;
}

export async function saveWarning(interactionId: number, generator: string, warning: string): Promise<void> {
  await dbPool.query(
    `INSERT INTO interaction_warnings (interaction_id, generator, warning) VALUES ($1,$2,$3)
     ON CONFLICT (interaction_id, generator) DO UPDATE SET warning = EXCLUDED.warning, created_at = NOW()`,
    [interactionId, generator, warning]
  );
}

export type AnomalyStatus = 'pending_review' | 'confirmed' | 'dismissed';

export interface AnomalyInput {
  medicineId: number;
  platformId: number;
  sellingPrice: number;
  score: number;
  aboveCeiling: boolean;
  explanation: string;
  contributions: unknown[];
}

// Re-detecting the same price refreshes the numbers but keeps whatever an admin already decided.
export async function upsertAnomaly(input: AnomalyInput): Promise<AnomalyStatus> {
  const result = await dbPool.query(
    `INSERT INTO price_anomalies (medicine_id, platform_id, selling_price, score, above_ceiling, explanation, contributions)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (medicine_id, platform_id, selling_price)
     DO UPDATE SET score = EXCLUDED.score, above_ceiling = EXCLUDED.above_ceiling, explanation = EXCLUDED.explanation,
       contributions = EXCLUDED.contributions
     RETURNING status`,
    [input.medicineId, input.platformId, input.sellingPrice, input.score, input.aboveCeiling, input.explanation, JSON.stringify(input.contributions)]
  );
  return result.rows[0].status as AnomalyStatus;
}

export interface AnomalyRecord {
  id: number;
  medicineId: number;
  medicine: string;
  platform: string;
  sellingPrice: number;
  score: number;
  aboveCeiling: boolean;
  explanation: string;
  status: AnomalyStatus;
  reviewNote: string | null;
  detectedAt: string;
}

export async function listAnomalies(status?: AnomalyStatus, limit = 100): Promise<AnomalyRecord[]> {
  const result = await dbPool.query(
    `SELECT a.*, m.medicine_name, p.platform_name FROM price_anomalies a
     JOIN medicines m ON m.id = a.medicine_id JOIN platforms p ON p.id = a.platform_id
     ${status ? 'WHERE a.status = $2' : ''} ORDER BY a.detected_at DESC, a.id DESC LIMIT $1`,
    status ? [limit, status] : [limit]
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    medicineId: Number(r.medicine_id),
    medicine: r.medicine_name,
    platform: r.platform_name,
    sellingPrice: Number(r.selling_price),
    score: Number(r.score),
    aboveCeiling: r.above_ceiling,
    explanation: r.explanation,
    status: r.status,
    reviewNote: r.review_note,
    detectedAt: new Date(r.detected_at).toISOString()
  }));
}

export async function reviewAnomaly(id: number, status: AnomalyStatus, reviewerId: number, note?: string): Promise<number | null> {
  const result = await dbPool.query(
    `UPDATE price_anomalies SET status = $2, reviewed_by = $3, review_note = $4, reviewed_at = NOW() WHERE id = $1 RETURNING medicine_id`,
    [id, status, reviewerId, note ?? null]
  );
  return result.rows[0] ? Number(result.rows[0].medicine_id) : null;
}

export async function getPriceHistory(medicineId: number, days = 90): Promise<{ date: string; platform: string; price: number }[]> {
  const result = await dbPool.query(
    `SELECT DISTINCT ON (h.recorded_at::date, h.platform_id) to_char(h.recorded_at, 'YYYY-MM-DD') AS day, p.platform_name, h.selling_price
     FROM price_history h JOIN platforms p ON p.id = h.platform_id
     WHERE h.medicine_id = $1 AND h.recorded_at > NOW() - make_interval(days => $2)
     ORDER BY h.recorded_at::date, h.platform_id, h.recorded_at DESC`,
    [medicineId, days]
  );
  return result.rows.map((r) => ({ date: r.day, platform: r.platform_name, price: Number(r.selling_price) }));
}

export async function saveRankingSnapshot(medicineId: number, ranked: unknown): Promise<void> {
  await dbPool.query('INSERT INTO ranking_snapshots (medicine_id, ranked) VALUES ($1, $2)', [medicineId, JSON.stringify(ranked)]);
}

// Lowest stored price per day for each medicine, oldest first.
export async function dailyLowestPrices(days = 7): Promise<Map<number, number[]>> {
  const result = await dbPool.query(
    `SELECT medicine_id, recorded_at::date AS day, MIN(selling_price) AS price FROM price_history
     WHERE recorded_at > NOW() - make_interval(days => $1) GROUP BY medicine_id, day ORDER BY medicine_id, day`,
    [days]
  );
  const trends = new Map<number, number[]>();
  for (const row of result.rows) {
    const id = Number(row.medicine_id);
    trends.set(id, [...(trends.get(id) ?? []), Number(row.price)]);
  }
  return trends;
}
