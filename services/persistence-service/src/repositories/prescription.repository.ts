import { dbPool } from '../migrations-client/connection';

export type PrescriptionStatus = 'uploaded' | 'ocr_processing' | 'structuring' | 'normalized' | 'failed';
export type ItemMatchStatus = 'matched' | 'low_confidence' | 'no_match';

export interface PrescriptionRecord {
  id: number;
  userId: number;
  status: PrescriptionStatus;
  ocrProvider: string | null;
  ocrConfidence: number | null;
  rawText: string | null;
  cleanedText: string | null;
  error: string | null;
  createdAt: string;
}

export interface NewPrescriptionItem {
  lineNo: number;
  rawLine: string;
  drugName: string;
  form?: string;
  strength?: string;
  dose?: { morning: number; afternoon: number; night: number };
  timesPerDay?: number;
  asNeeded: boolean;
  frequencyText?: string;
  durationDays?: number;
  instructions?: string;
  parseConfidence: number;
  medicineId: number | null;
  matchStatus: ItemMatchStatus;
  matchScore: number;
}

export interface PrescriptionItemRecord extends NewPrescriptionItem {
  id: number;
  medicineName: string | null;
}

const UPDATABLE_COLUMNS = {
  status: 'status',
  ocrProvider: 'ocr_provider',
  ocrConfidence: 'ocr_confidence',
  rawText: 'raw_text',
  cleanedText: 'cleaned_text',
  error: 'error'
} as const;

type PrescriptionUpdate = Partial<Pick<PrescriptionRecord, keyof typeof UPDATABLE_COLUMNS>>;

const num = (value: unknown) => (value === null || value === undefined ? undefined : Number(value));

function mapPrescription(row: Record<string, unknown>): PrescriptionRecord {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    status: row.status as PrescriptionStatus,
    ocrProvider: (row.ocr_provider as string | null) ?? null,
    ocrConfidence: num(row.ocr_confidence) ?? null,
    rawText: (row.raw_text as string | null) ?? null,
    cleanedText: (row.cleaned_text as string | null) ?? null,
    error: (row.error as string | null) ?? null,
    createdAt: new Date(String(row.created_at)).toISOString()
  };
}

function mapItem(row: Record<string, unknown>): PrescriptionItemRecord {
  const hasDose = row.dose_morning !== null || row.dose_afternoon !== null || row.dose_night !== null;
  return {
    id: Number(row.id),
    lineNo: Number(row.line_no),
    rawLine: String(row.raw_line),
    drugName: String(row.drug_name),
    form: (row.form as string | null) ?? undefined,
    strength: (row.strength as string | null) ?? undefined,
    dose: hasDose ? { morning: num(row.dose_morning) ?? 0, afternoon: num(row.dose_afternoon) ?? 0, night: num(row.dose_night) ?? 0 } : undefined,
    timesPerDay: num(row.times_per_day),
    asNeeded: Boolean(row.as_needed),
    frequencyText: (row.frequency_text as string | null) ?? undefined,
    durationDays: num(row.duration_days),
    instructions: (row.instructions as string | null) ?? undefined,
    parseConfidence: Number(row.parse_confidence),
    medicineId: row.medicine_id === null ? null : Number(row.medicine_id),
    medicineName: (row.medicine_name as string | null) ?? null,
    matchStatus: row.match_status as ItemMatchStatus,
    matchScore: Number(row.match_score)
  };
}

export async function createPrescription(userId: number): Promise<number> {
  const result = await dbPool.query('INSERT INTO prescriptions (user_id) VALUES ($1) RETURNING id', [userId]);
  return Number(result.rows[0].id);
}

export async function updatePrescription(id: number, update: PrescriptionUpdate): Promise<void> {
  const entries = Object.entries(update).filter(([key, value]) => key in UPDATABLE_COLUMNS && value !== undefined);
  if (entries.length === 0) return;
  const sets = entries.map(([key], i) => `${UPDATABLE_COLUMNS[key as keyof typeof UPDATABLE_COLUMNS]} = $${i + 2}`);
  await dbPool.query(`UPDATE prescriptions SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1`, [id, ...entries.map(([, v]) => v)]);
}

export async function savePrescriptionItems(prescriptionId: number, items: NewPrescriptionItem[]): Promise<void> {
  for (const item of items) {
    await dbPool.query(
      `INSERT INTO prescription_items (prescription_id, line_no, raw_line, drug_name, form, strength, dose_morning, dose_afternoon,
         dose_night, times_per_day, as_needed, frequency_text, duration_days, instructions, parse_confidence, medicine_id, match_status, match_score)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
      [
        prescriptionId, item.lineNo, item.rawLine, item.drugName, item.form ?? null, item.strength ?? null,
        item.dose?.morning ?? null, item.dose?.afternoon ?? null, item.dose?.night ?? null, item.timesPerDay ?? null,
        item.asNeeded, item.frequencyText ?? null, item.durationDays ?? null, item.instructions ?? null,
        item.parseConfidence, item.medicineId, item.matchStatus, item.matchScore
      ]
    );
  }
}

// Background jobs live in memory; after a restart, anything still in progress will never finish.
export async function failStuckPrescriptions(olderThanMinutes = 10): Promise<number> {
  const result = await dbPool.query(
    `UPDATE prescriptions SET status = 'failed', error = 'Processing was interrupted; please upload again', updated_at = NOW()
     WHERE status IN ('uploaded', 'ocr_processing', 'structuring') AND updated_at < NOW() - make_interval(mins => $1)`,
    [olderThanMinutes]
  );
  return result.rowCount ?? 0;
}

// Scoped by owner: someone else's prescription looks exactly like a missing one.
export async function getPrescriptionForUser(
  id: number,
  userId: number
): Promise<{ prescription: PrescriptionRecord; items: PrescriptionItemRecord[] } | null> {
  const found = await dbPool.query('SELECT * FROM prescriptions WHERE id = $1 AND user_id = $2', [id, userId]);
  if (found.rowCount === 0) return null;
  const items = await dbPool.query(
    `SELECT i.*, m.medicine_name FROM prescription_items i LEFT JOIN medicines m ON m.id = i.medicine_id
     WHERE i.prescription_id = $1 ORDER BY i.line_no`,
    [id]
  );
  return { prescription: mapPrescription(found.rows[0]), items: items.rows.map(mapItem) };
}

export async function listPrescriptionsForUser(userId: number): Promise<PrescriptionRecord[]> {
  const result = await dbPool.query('SELECT * FROM prescriptions WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50', [userId]);
  return result.rows.map(mapPrescription);
}

// Lets the owner confirm or correct which medicine a line refers to.
export async function setItemMedicine(prescriptionId: number, itemId: number, userId: number, medicineId: number): Promise<boolean> {
  const result = await dbPool.query(
    `UPDATE prescription_items i SET medicine_id = $4, match_status = 'matched', match_score = 100 FROM prescriptions p
     WHERE i.id = $2 AND i.prescription_id = $1 AND p.id = i.prescription_id AND p.user_id = $3`,
    [prescriptionId, itemId, userId, medicineId]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function logNormalization(query: string, medicineId: number | null, status: string, score: number): Promise<void> {
  await dbPool.query('INSERT INTO normalization_logs (query, medicine_id, status, score) VALUES ($1, $2, $3, $4)', [query.slice(0, 200), medicineId, status, score]);
}

