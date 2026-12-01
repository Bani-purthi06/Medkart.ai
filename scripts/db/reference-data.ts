// Loads every CSV under data/seeds/. Replace the sample-*.csv files with real data using the same columns.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { dbPool } from '@medcompare/persistence-service';

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') (row.push(field), (field = ''));
    else if (c === '\n') (row.push(field), rows.push(row), (row = []), (field = ''));
    else if (c !== '\r') field += c;
  }
  if (field || row.length) (row.push(field), rows.push(row));
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim()));
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((name, i) => [name.trim(), (r[i] ?? '').trim()])));
}

function readFolder(root: string, folder: string): { file: string; rows: Record<string, string>[] }[] {
  const dir = path.join(root, 'data/seeds', folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.csv'))
    .sort()
    .map((file) => ({ file, rows: parseCsv(readFileSync(path.join(dir, file), 'utf8')) }));
}

async function saltId(name: string): Promise<number> {
  const found = await dbPool.query('SELECT id FROM salts WHERE LOWER(salt_name) = LOWER($1)', [name]);
  if (found.rows[0]) return Number(found.rows[0].id);
  const created = await dbPool.query('INSERT INTO salts (salt_name) VALUES ($1) RETURNING id', [name]);
  return Number(created.rows[0].id);
}

export async function loadReferenceData(root: string) {
  const counts = { medicines: 0, ceilings: 0, interactions: 0 };

  for (const { rows } of readFolder(root, 'generics')) {
    for (const r of rows) {
      const rxOnly = r.rx_required.toLowerCase() !== 'no';
      if (!r.brand_name) {
        await dbPool.query('UPDATE medicines SET is_rx_only = $2, use_case = $3 WHERE medicine_name = $1', [r.medicine_name, rxOnly, r.use_case || null]);
        continue;
      }
      const salt = await saltId(r.salt);
      const medicine = await dbPool.query(
        `INSERT INTO medicines (medicine_name, brand_name, salt_id, dosage_form, strength, manufacturer, is_rx_only, use_case)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (medicine_name) DO UPDATE SET is_rx_only = EXCLUDED.is_rx_only, use_case = EXCLUDED.use_case
         RETURNING id`,
        [r.medicine_name, r.brand_name, salt, r.dosage_form, r.strength, r.manufacturer || null, rxOnly, r.use_case || null]
      );
      const id = Number(medicine.rows[0].id);
      await dbPool.query('INSERT INTO medicine_salt_map (medicine_id, salt_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, salt]);
      await dbPool.query('INSERT INTO medicine_aliases (medicine_id, alias) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, r.brand_name]);
      await dbPool.query(
        `INSERT INTO prices (medicine_id, platform_id, mrp, selling_price, pack_size, source_url)
         SELECT $1, p.id, $3, $4, $5, p.base_url FROM platforms p
         WHERE p.platform_slug = $2 AND NOT EXISTS (SELECT 1 FROM prices x WHERE x.medicine_id = $1 AND x.platform_id = p.id)`,
        [id, r.platform_slug, r.mrp, r.selling_price, r.pack_size]
      );
      counts.medicines++;
    }
  }

  for (const { file, rows } of readFolder(root, 'nppa')) {
    for (const r of rows) {
      await dbPool.query(
        `INSERT INTO nppa_price_ceiling (salt_id, strength, dosage_form, ceiling_per_unit, source, effective_date, is_sample)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (salt_id, strength, dosage_form) DO UPDATE SET ceiling_per_unit = EXCLUDED.ceiling_per_unit,
           source = EXCLUDED.source, effective_date = EXCLUDED.effective_date, is_sample = EXCLUDED.is_sample
         WHERE nppa_price_ceiling.is_sample OR NOT EXCLUDED.is_sample`,
        [await saltId(r.salt), r.strength, r.dosage_form, r.ceiling_price_per_unit, r.source, r.effective_date || null, file.startsWith('sample')]
      );
      counts.ceilings++;
    }
  }

  for (const { file, rows } of readFolder(root, 'interactions')) {
    for (const r of rows) {
      const [a, b] = [await saltId(r.salt_a), await saltId(r.salt_b)].sort((x, y) => x - y);
      // A row only counts as verified when it names a reviewer; real data never gets overwritten by samples.
      const isSample = file.startsWith('sample') || !r.verified_by;
      await dbPool.query(
        `INSERT INTO drug_interactions (salt_a_id, salt_b_id, severity, effect, advice, source, verified_by, is_sample)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (salt_a_id, salt_b_id) DO UPDATE SET severity = EXCLUDED.severity, effect = EXCLUDED.effect,
           advice = EXCLUDED.advice, source = EXCLUDED.source, verified_by = EXCLUDED.verified_by, is_sample = EXCLUDED.is_sample
         WHERE drug_interactions.is_sample OR NOT EXCLUDED.is_sample`,
        [a, b, r.severity.toLowerCase(), r.effect, r.advice, r.source, r.verified_by || null, isSample]
      );
      counts.interactions++;
    }
  }
  // Cached wording may describe facts that just changed.
  await dbPool.query('DELETE FROM interaction_warnings');
  return counts;
}
