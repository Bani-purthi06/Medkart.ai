// Progressive comparison over WebSocket: stored prices first, then each pharmacy as its live fetch finishes.
import type { Server } from 'node:http';
import { z } from 'zod';

import { track } from '@medcompare/analytics-service';
import { verifyAccessToken, type AuthContext } from '@medcompare/auth-service';
import { invalidateComparisons } from '@medcompare/cache-service';
import { liveFetchEnabled, refreshPrices } from '@medcompare/fetch-service';
import { resolveMedicine } from '@medcompare/normalization-service';
import { getMedicineById } from '@medcompare/persistence-service';
import { attachStreamServer } from '@medcompare/realtime-service';

import { comparisonFor } from './comparison';

const request = z.object({ type: z.literal('compare'), query: z.string().trim().min(2).max(100) });

export function attachCompareStream(server: Server, allowedOrigins: string[]) {
  return attachStreamServer<AuthContext>(server, {
    path: '/api/v1/compare/stream',
    allowedOrigins,
    authenticate: verifyAccessToken,
    async handle(user, message, emit) {
      const parsed = request.safeParse(message);
      if (!parsed.success) return emit({ type: 'error', message: 'Send {"type":"compare","query":"<medicine>"}' });

      const match = await resolveMedicine(parsed.data.query);
      emit({ type: 'match', match });
      const medicine = match.medicineId === null ? null : await getMedicineById(match.medicineId);
      if (!medicine) return emit({ type: 'done', found: false });

      emit({ type: 'comparison', ...(await comparisonFor(medicine)) });
      track({ type: 'compare_view', userId: user.userId, orgId: user.orgId, medicineId: medicine.id });

      if (liveFetchEnabled()) {
        const outcomes = await refreshPrices(medicine, (outcome) => emit({ type: 'platform', outcome }));
        if (outcomes.some((o) => o.status === 'updated')) {
          await invalidateComparisons(medicine.id);
          emit({ type: 'comparison', ...(await comparisonFor(medicine)) });
        }
      }
      emit({ type: 'done', found: true, live: liveFetchEnabled() });
    }
  });
}
