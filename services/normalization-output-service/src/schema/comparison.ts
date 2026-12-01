import { z } from 'zod';

export const platformPriceSchema = z.object({
  platform: z.object({ id: z.number(), name: z.string(), slug: z.string() }),
  mrp: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  discountPct: z.number().min(0).max(100),
  packSize: z.string().optional(),
  deliveryEta: z.string().optional(),
  priceUpdatedAt: z.string().optional(),
  sourceUrl: z.string().optional(),
  isCheapest: z.boolean(),
  inStock: z.boolean(),
  unitPrice: z.number().optional(),
  rankScore: z.number().min(0).max(100).optional(),
  anomaly: z
    .object({ score: z.number(), aboveCeiling: z.boolean(), explanation: z.string() })
    .optional()
});

export const comparisonSchema = z.object({
  medicine: z.object({
    id: z.number(),
    name: z.string(),
    brand: z.string(),
    manufacturer: z.string().optional(),
    dosageForm: z.string().optional(),
    strength: z.string().optional(),
    useCase: z.string().optional(),
    salts: z.array(z.string()),
    rxStatus: z.enum(['rx_required', 'otc']),
    rxRequired: z.boolean()
  }),
  prices: z.array(platformPriceSchema),
  savingsVsHighest: z.number().nonnegative(),
  nppa: z.object({ ceilingPerUnit: z.number(), isSample: z.boolean(), source: z.string() }).optional()
});

export type PlatformPrice = z.infer<typeof platformPriceSchema>;
export type Comparison = z.infer<typeof comparisonSchema>;
