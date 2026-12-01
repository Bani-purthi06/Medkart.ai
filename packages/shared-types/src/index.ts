export interface Salt {
  id: number;
  saltName: string;
  saltStrength?: string;
  therapeuticClass?: string;
}

export interface Medicine {
  id: number;
  medicineName: string;
  brandName: string;
  saltId?: number | null;
  dosageForm?: string;
  strength?: string;
  manufacturer?: string;
  isRxOnly?: boolean;
  useCase?: string;
}

export type RxStatus = 'rx_required' | 'otc';

export interface Substitute {
  id: number;
  medicineId: number;
  substituteMedicineId: number;
  rationale?: string;
  trustScore: number;
}

export interface Platform {
  id: number;
  platformName: string;
  platformSlug: string;
  baseUrl?: string;
  isActive?: boolean;
}

export interface Price {
  id: number;
  medicineId: number;
  platformId: number;
  mrp: number;
  sellingPrice: number;
  packSize?: string;
  currency?: string;
  fetchedAt?: string;
  sourceUrl?: string;
  deliveryEta?: string;
  inStock?: boolean;
}

export type Role = 'customer' | 'org_admin' | 'platform_admin';

export type OrganisationType = 'insurer' | 'hospital' | 'other';

export interface Organisation {
  id: number;
  name: string;
  orgType: OrganisationType;
}

export interface User {
  id: number;
  email: string;
  fullName?: string;
  role: Role;
  orgId: number | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface CompareResult {
  medicine: Medicine;
  prices: Price[];
  cheapestPrice?: Price;
  cacheHit: boolean;
}
