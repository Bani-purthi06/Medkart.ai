import { dbPool } from '../migrations-client/connection';

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (v: unknown) => new Date(v as string).toISOString();

// Lowest in-stock price on an enabled platform.
const CURRENT_PRICE = `(SELECT MIN(p.selling_price) FROM prices p JOIN platforms pl ON pl.id = p.platform_id AND pl.is_active
  WHERE p.medicine_id = x.medicine_id AND p.in_stock)`;

export interface WatchlistRecord {
  id: number;
  medicineId: number;
  targetPrice: number;
  currentPrice: number | null;
  createdAt: string;
}

const mapWatch = (r: Record<string, unknown>): WatchlistRecord => ({
  id: Number(r.id),
  medicineId: Number(r.medicine_id),
  targetPrice: Number(r.target_price),
  currentPrice: num(r.current_price),
  createdAt: iso(r.created_at)
});

export async function listWatchlist(userId: number): Promise<WatchlistRecord[]> {
  const result = await dbPool.query(
    `SELECT x.*, ${CURRENT_PRICE} AS current_price FROM watchlists x WHERE x.user_id = $1 ORDER BY x.created_at DESC`,
    [userId]
  );
  return result.rows.map(mapWatch);
}

export async function upsertWatch(userId: number, medicineId: number, targetPrice: number): Promise<number> {
  const result = await dbPool.query(
    `INSERT INTO watchlists (user_id, medicine_id, target_price) VALUES ($1,$2,$3)
     ON CONFLICT (user_id, medicine_id) DO UPDATE SET target_price = EXCLUDED.target_price, last_alerted_price = NULL RETURNING id`,
    [userId, medicineId, targetPrice]
  );
  return Number(result.rows[0].id);
}

export async function updateWatch(userId: number, id: number, targetPrice: number): Promise<boolean> {
  const result = await dbPool.query(
    'UPDATE watchlists SET target_price = $3, last_alerted_price = NULL WHERE id = $2 AND user_id = $1',
    [userId, id, targetPrice]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteWatch(userId: number, id: number): Promise<boolean> {
  return ((await dbPool.query('DELETE FROM watchlists WHERE id = $2 AND user_id = $1', [userId, id])).rowCount ?? 0) > 0;
}

export interface DueAlert {
  userId: number;
  medicineId: number;
  medicineName: string;
  channels: string[];
  price: number | null;
  targetPrice: number | null;
}

// Marks and returns watches whose price just reached the target. Each drop is claimed once, even with two schedulers.
export async function claimPriceDrops(): Promise<DueAlert[]> {
  // A price that climbed back above the target re-arms the alert.
  await dbPool.query(`UPDATE watchlists x SET last_alerted_price = NULL WHERE last_alerted_price IS NOT NULL AND ${CURRENT_PRICE} > x.target_price`);
  const result = await dbPool.query(
    `WITH due AS (
       SELECT x.id, ${CURRENT_PRICE} AS price FROM watchlists x
     )
     UPDATE watchlists w SET last_alerted_price = due.price FROM due, users u, medicines m
     WHERE w.id = due.id AND u.id = w.user_id AND u.is_active AND m.id = w.medicine_id
       AND due.price <= w.target_price AND (w.last_alerted_price IS NULL OR due.price < w.last_alerted_price)
     RETURNING w.user_id, w.medicine_id, m.medicine_name, u.notify_channels, due.price, w.target_price`
  );
  return result.rows.map((r) => ({
    userId: Number(r.user_id),
    medicineId: Number(r.medicine_id),
    medicineName: r.medicine_name,
    channels: r.notify_channels,
    price: Number(r.price),
    targetPrice: Number(r.target_price)
  }));
}

export async function claimDueRefills(): Promise<DueAlert[]> {
  const result = await dbPool.query(
    `UPDATE refill_reminders r SET next_reminder_on = GREATEST(r.next_reminder_on, CURRENT_DATE) + r.interval_days
     FROM users u, medicines m
     WHERE u.id = r.user_id AND u.is_active AND m.id = r.medicine_id AND r.is_active AND r.next_reminder_on <= CURRENT_DATE
     RETURNING r.user_id, r.medicine_id, m.medicine_name, u.notify_channels`
  );
  return result.rows.map((r) => ({
    userId: Number(r.user_id),
    medicineId: Number(r.medicine_id),
    medicineName: r.medicine_name,
    channels: r.notify_channels,
    price: null,
    targetPrice: null
  }));
}

export interface RefillRecord {
  id: number;
  medicineId: number;
  medicineName: string;
  intervalDays: number;
  nextReminderOn: string;
  isActive: boolean;
}

export async function listRefills(userId: number): Promise<RefillRecord[]> {
  const result = await dbPool.query(
    `SELECT r.*, to_char(r.next_reminder_on, 'YYYY-MM-DD') AS next_on, m.medicine_name FROM refill_reminders r
     JOIN medicines m ON m.id = r.medicine_id WHERE r.user_id = $1 ORDER BY r.next_reminder_on, r.id`,
    [userId]
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    medicineId: Number(r.medicine_id),
    medicineName: r.medicine_name,
    intervalDays: Number(r.interval_days),
    nextReminderOn: r.next_on,
    isActive: r.is_active
  }));
}

export async function upsertRefill(userId: number, medicineId: number, intervalDays: number, nextOn: string): Promise<number> {
  const result = await dbPool.query(
    `INSERT INTO refill_reminders (user_id, medicine_id, interval_days, next_reminder_on) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, medicine_id) DO UPDATE SET interval_days = EXCLUDED.interval_days,
       next_reminder_on = EXCLUDED.next_reminder_on, is_active = TRUE RETURNING id`,
    [userId, medicineId, intervalDays, nextOn]
  );
  return Number(result.rows[0].id);
}

export async function updateRefill(
  userId: number,
  id: number,
  change: { intervalDays?: number; nextReminderOn?: string; isActive?: boolean }
): Promise<boolean> {
  const result = await dbPool.query(
    `UPDATE refill_reminders SET interval_days = COALESCE($3, interval_days), next_reminder_on = COALESCE($4::date, next_reminder_on),
       is_active = COALESCE($5, is_active) WHERE id = $2 AND user_id = $1`,
    [userId, id, change.intervalDays ?? null, change.nextReminderOn ?? null, change.isActive ?? null]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteRefill(userId: number, id: number): Promise<boolean> {
  return ((await dbPool.query('DELETE FROM refill_reminders WHERE id = $2 AND user_id = $1', [userId, id])).rowCount ?? 0) > 0;
}

export interface AlertRecord {
  id: number;
  medicineId: number;
  type: 'price_drop' | 'refill';
  triggeredPrice: number | null;
  channel: string;
  message: string;
  read: boolean;
  sentAt: string;
}

export async function insertAlert(alert: { userId: number; medicineId: number; type: 'price_drop' | 'refill'; price: number | null; channel: string; message: string }): Promise<void> {
  await dbPool.query(
    'INSERT INTO alert_events (user_id, medicine_id, alert_type, triggered_price, channel, message) VALUES ($1,$2,$3,$4,$5,$6)',
    [alert.userId, alert.medicineId, alert.type, alert.price, alert.channel, alert.message]
  );
}

export async function listAlerts(userId: number): Promise<AlertRecord[]> {
  const result = await dbPool.query('SELECT * FROM alert_events WHERE user_id = $1 ORDER BY sent_at DESC, id DESC LIMIT 100', [userId]);
  return result.rows.map((r) => ({
    id: Number(r.id),
    medicineId: Number(r.medicine_id),
    type: r.alert_type,
    triggeredPrice: num(r.triggered_price),
    channel: r.channel,
    message: r.message,
    read: r.is_read,
    sentAt: iso(r.sent_at)
  }));
}

export async function markAlertRead(userId: number, id: number): Promise<boolean> {
  return ((await dbPool.query('UPDATE alert_events SET is_read = TRUE WHERE id = $2 AND user_id = $1', [userId, id])).rowCount ?? 0) > 0;
}

// ---- analytics ----

export type AnalyticsEventType = 'search' | 'compare_view' | 'click_out' | 'prescription_upload' | 'symptom_search';

export async function insertEvent(event: {
  type: AnalyticsEventType;
  userId?: number | null;
  orgId?: number | null;
  medicineId?: number | null;
  platformId?: number | null;
  price?: number | null;
  savings?: number | null;
}): Promise<void> {
  await dbPool.query(
    'INSERT INTO analytics_events (event_type, user_id, org_id, medicine_id, platform_id, price, savings) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [event.type, event.userId ?? null, event.orgId ?? null, event.medicineId ?? null, event.platformId ?? null, event.price ?? null, event.savings ?? null]
  );
}

// orgId null means every organisation and individual users.
const scope = (orgId: number | null) => ({ where: `occurred_at > NOW() - make_interval(days => $1)${orgId === null ? '' : ' AND org_id = $2'}`, orgId });
const params = (days: number, orgId: number | null) => (orgId === null ? [days] : [days, orgId]);

export async function eventTotals(days: number, orgId: number | null) {
  const result = await dbPool.query(
    `SELECT event_type, COUNT(*) AS events, COUNT(DISTINCT user_id) AS users, COALESCE(SUM(savings), 0) AS savings
     FROM analytics_events WHERE ${scope(orgId).where} GROUP BY event_type`,
    params(days, orgId)
  );
  const users = await dbPool.query(`SELECT COUNT(DISTINCT user_id) AS users FROM analytics_events WHERE ${scope(orgId).where}`, params(days, orgId));
  return {
    activeUsers: Number(users.rows[0].users),
    byType: result.rows.map((r) => ({ type: r.event_type as AnalyticsEventType, events: Number(r.events), users: Number(r.users), savings: Number(r.savings) }))
  };
}

export async function dailyEventCounts(days: number, orgId: number | null) {
  const result = await dbPool.query(
    `SELECT to_char(occurred_at, 'YYYY-MM-DD') AS day, event_type, COUNT(*) AS events FROM analytics_events
     WHERE ${scope(orgId).where} GROUP BY 1, 2 ORDER BY 1`,
    params(days, orgId)
  );
  return result.rows.map((r) => ({ day: r.day as string, type: r.event_type as AnalyticsEventType, events: Number(r.events) }));
}

export async function mostCompared(days: number, orgId: number | null, limit = 5) {
  const result = await dbPool.query(
    `SELECT m.medicine_name AS name, COUNT(*) AS count FROM analytics_events e JOIN medicines m ON m.id = e.medicine_id
     WHERE e.event_type = 'compare_view' AND ${scope(orgId).where.replace('org_id', 'e.org_id')} GROUP BY m.medicine_name
     ORDER BY count DESC, name LIMIT ${Math.trunc(limit)}`,
    params(days, orgId)
  );
  return result.rows.map((r) => ({ name: r.name as string, count: Number(r.count) }));
}

export async function platformCounts() {
  const result = await dbPool.query(
    `SELECT (SELECT COUNT(*) FROM medicines) AS medicines, (SELECT COUNT(*) FROM users WHERE is_active) AS users,
            (SELECT COUNT(*) FROM price_anomalies WHERE status = 'pending_review') AS open_anomalies`
  );
  const r = result.rows[0];
  return { medicines: Number(r.medicines), activeAccounts: Number(r.users), openAnomalies: Number(r.open_anomalies) };
}

// ---- accounts, organisations, pharmacy sources ----

export async function getAccount(userId: number) {
  const result = await dbPool.query('SELECT * FROM users WHERE id = $1', [userId]);
  const r = result.rows[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    email: r.email as string,
    fullName: (r.full_name as string | null) ?? '',
    phone: (r.phone as string | null) ?? '',
    role: r.role as 'customer' | 'org_admin' | 'platform_admin',
    orgId: num(r.org_id),
    isActive: r.is_active as boolean,
    notifyChannels: r.notify_channels as string[]
  };
}

export async function updateProfile(userId: number, change: { fullName?: string; phone?: string; notifyChannels?: string[] }): Promise<void> {
  await dbPool.query(
    `UPDATE users SET full_name = COALESCE($2, full_name), phone = COALESCE($3, phone),
       notify_channels = COALESCE($4, notify_channels), updated_at = NOW() WHERE id = $1`,
    [userId, change.fullName ?? null, change.phone ?? null, change.notifyChannels ?? null]
  );
}

export async function setPasswordHash(userId: number, passwordHash: string): Promise<void> {
  await dbPool.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [userId, passwordHash]);
}

export async function listUsers(search = '') {
  const result = await dbPool.query(
    `SELECT u.id, u.email, u.full_name, u.phone, u.role, u.org_id, u.is_active, u.created_at, o.name AS org_name,
       (SELECT COUNT(*) FROM watchlists w WHERE w.user_id = u.id) AS watchlist_count
     FROM users u LEFT JOIN organisations o ON o.id = u.org_id
     WHERE $1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.full_name ILIKE '%' || $1 || '%'
     ORDER BY u.created_at DESC LIMIT 200`,
    [search]
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    email: r.email as string,
    fullName: (r.full_name as string | null) ?? '',
    phone: (r.phone as string | null) ?? '',
    role: r.role as string,
    orgId: num(r.org_id),
    orgName: r.org_name as string | null,
    active: r.is_active as boolean,
    signupDate: iso(r.created_at),
    watchlistCount: Number(r.watchlist_count)
  }));
}

export async function updateUserAccess(id: number, change: { active?: boolean; role?: string; orgId?: number | null }): Promise<boolean> {
  const result = await dbPool.query(
    `UPDATE users SET is_active = COALESCE($2, is_active), role = COALESCE($3, role),
       org_id = CASE WHEN $4 THEN $5::bigint ELSE org_id END, updated_at = NOW() WHERE id = $1`,
    [id, change.active ?? null, change.role ?? null, change.orgId !== undefined, change.orgId ?? null]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listOrganisations() {
  const result = await dbPool.query(
    `SELECT o.*, (SELECT COUNT(*) FROM users u WHERE u.org_id = o.id) AS members FROM organisations o ORDER BY o.name`
  );
  return result.rows.map((r) => ({ id: Number(r.id), name: r.name as string, orgType: r.org_type as string, members: Number(r.members) }));
}

export async function listPharmacySources() {
  const result = await dbPool.query(
    `SELECT p.*, s.last_run_at, s.last_success_at, s.last_status, s.last_error FROM platforms p
     LEFT JOIN platform_fetch_status s ON s.platform_id = p.id ORDER BY p.id`
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    name: r.platform_name as string,
    slug: r.platform_slug as string,
    baseUrl: (r.base_url as string | null) ?? '',
    enabled: r.is_active as boolean,
    fetchMode: r.fetch_mode as 'static' | 'browser',
    lastRunAt: r.last_run_at ? iso(r.last_run_at) : null,
    lastSuccessAt: r.last_success_at ? iso(r.last_success_at) : null,
    lastStatus: r.last_status as string | null,
    lastError: r.last_error as string | null
  }));
}

export async function addPharmacySource(input: { name: string; slug: string; baseUrl: string; fetchMode: 'static' | 'browser' }): Promise<number> {
  // New sources start switched off: they only produce prices once a connector exists.
  const result = await dbPool.query(
    'INSERT INTO platforms (platform_name, platform_slug, base_url, fetch_mode, is_active) VALUES ($1,$2,$3,$4,FALSE) RETURNING id',
    [input.name, input.slug, input.baseUrl, input.fetchMode]
  );
  return Number(result.rows[0].id);
}

export async function recordFetchStatus(platformId: number, status: string, error?: string): Promise<void> {
  await dbPool.query(
    `INSERT INTO platform_fetch_status (platform_id, last_run_at, last_success_at, last_status, last_error)
     VALUES ($1, NOW(), CASE WHEN $2 = 'updated' THEN NOW() END, $2, $3)
     ON CONFLICT (platform_id) DO UPDATE SET last_run_at = NOW(),
       last_success_at = CASE WHEN $2 = 'updated' THEN NOW() ELSE platform_fetch_status.last_success_at END,
       last_status = $2, last_error = $3`,
    [platformId, status, error ?? null]
  );
}
