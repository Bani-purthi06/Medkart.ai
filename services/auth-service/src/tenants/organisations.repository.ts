import { dbPool } from '@medcompare/persistence-service';
import type { Organisation, OrganisationType } from '@medcompare/shared-types';

function mapOrganisation(row: Record<string, unknown>): Organisation {
  return { id: Number(row.id), name: String(row.name), orgType: row.org_type as OrganisationType };
}

export async function createOrganisation(name: string, orgType: OrganisationType): Promise<Organisation> {
  const result = await dbPool.query('INSERT INTO organisations (name, org_type) VALUES ($1, $2) RETURNING *', [name, orgType]);
  return mapOrganisation(result.rows[0]);
}

export async function getOrganisationById(id: number): Promise<Organisation | null> {
  const result = await dbPool.query('SELECT * FROM organisations WHERE id = $1', [id]);
  return result.rowCount === 0 ? null : mapOrganisation(result.rows[0]);
}
