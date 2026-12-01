// OPTIONAL DEMO DATA for your own computer: gives every medicine a price and a delivery time at each active pharmacy.
// All numbers are INVENTED and are not real pharmacy prices. Never run this on a database real users see.
// Existing prices are kept. Safe to run again. Usage: npm run db:demo-prices
import '../../services/api-gateway/src/load-env';

import { invalidateComparisons, redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';

const DELIVERY = ['Today', 'Tomorrow', 'In 2 days', 'In 2 days', 'In 3 days'];
// Spread around the base price. Rotated per medicine so the same pharmacy is not always the cheapest.
const SPREAD = [0.94, 0.97, 1, 1.03, 1.06];
const PACKS: Record<string, { size: string; units: number }> = {
  tablet: { size: '10 tablets', units: 10 },
  capsule: { size: '10 capsules', units: 10 },
  syrup: { size: '1 bottle', units: 1 },
  sachet: { size: '1 sachet', units: 1 },
  lozenge: { size: '10 lozenges', units: 10 }
};

const rupees = (value: number) => Math.round(value * 100) / 100;

async function run(): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('demo prices are not allowed when NODE_ENV=production');

  const platforms = (await dbPool.query('SELECT id FROM platforms WHERE is_active ORDER BY id')).rows;
  const medicines = (await dbPool.query('SELECT id, salt_id, strength, dosage_form FROM medicines ORDER BY id')).rows;
  let added = 0;

  for (const medicine of medicines) {
    const id = Number(medicine.id);
    const existing = (await dbPool.query('SELECT platform_id, mrp, selling_price, pack_size, fetched_at FROM prices WHERE medicine_id = $1', [id])).rows;
    const pack = PACKS[String(medicine.dosage_form ?? '').toLowerCase()] ?? PACKS.tablet;
    const ceiling = (
      await dbPool.query('SELECT ceiling_per_unit FROM nppa_price_ceiling WHERE salt_id = $1 AND strength = $2 AND dosage_form = $3', [
        medicine.salt_id,
        medicine.strength,
        medicine.dosage_form
      ])
    ).rows[0];

    // Stay close to prices already stored; otherwise stay under the sample ceiling so nothing is wrongly flagged.
    const known = existing.map((row) => Number(row.selling_price)).sort((a, b) => a - b);
    const base = known.length
      ? known[Math.floor(known.length / 2)]
      : ceiling
        ? Number(ceiling.ceiling_per_unit) * pack.units * 0.7
        : 30 + ((id * 13) % 90);
    const mrp = existing.length ? Math.max(...existing.map((row) => Number(row.mrp))) : rupees(base * 1.35);

    for (const [index, platform] of platforms.entries()) {
      if (existing.some((row) => String(row.platform_id) === String(platform.id))) continue;
      // No source_url: that marks the row as demo data, and the link opens the pharmacy's search page.
      await dbPool.query(
        `INSERT INTO prices (medicine_id, platform_id, mrp, selling_price, pack_size, delivery_eta, fetched_at)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, NOW()))`,
        [
          id,
          platform.id,
          mrp,
          Math.min(mrp, rupees(base * SPREAD[(index + id) % SPREAD.length])),
          existing[0]?.pack_size ?? pack.size,
          DELIVERY[(index * 2 + id) % DELIVERY.length],
          existing[0]?.fetched_at ?? null
        ]
      );
      added++;
    }
  }

  // Sample prices that came with the project have no delivery time. Rows fetched from a real product page are left alone.
  const timed = await dbPool.query(
    `UPDATE prices x SET delivery_eta = ($1::text[])[1 + MOD(((x.platform_id - 1) * 2 + x.medicine_id)::int, $2)]
     FROM platforms p
     WHERE p.id = x.platform_id AND x.delivery_eta IS NULL AND (x.source_url IS NULL OR x.source_url = p.base_url)`,
    [DELIVERY, DELIVERY.length]
  );

  if (!redisClient.isOpen) await redisClient.connect();
  await invalidateComparisons();
  console.log(`demo data: ${added} price(s) added, ${timed.rowCount} delivery time(s) filled in. These are NOT real prices.`);
}

run()
  .catch((error) => {
    console.error('demo prices failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await dbPool.end();
    if (redisClient.isOpen) await redisClient.quit();
  });
