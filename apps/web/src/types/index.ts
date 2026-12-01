export type Role = "customer" | "org_admin" | "platform_admin";

export interface AuthUser {
  id: number;
  email: string;
  fullName?: string;
  phone?: string;
  role: Role;
  orgId: number | null;
  notifyChannels?: string[];
}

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
  dosageForm: string;
  strength: string;
  manufacturer: string;
  isRxOnly: boolean;
  useCase?: string;
  aliases: string[];
  salts: Salt[];
  nppaCeiling?: number;
  nppaIsSample?: boolean;
  lowestPrice: number | null;
  inStock: boolean;
  trend7d: number[];
}

export interface PriceAnomaly {
  score: number;
  aboveCeiling: boolean;
  explanation: string;
}

export interface PlatformPrice {
  id: number;
  medicineId: number;
  platformName: string;
  platformSlug: string;
  mrp: number;
  sellingPrice: number;
  discountPct: number;
  unitPrice?: number;
  packSize?: string;
  deliveryEta?: string;
  inStock: boolean;
  fetchedAt?: string;
  sourceUrl?: string;
  deltaPct?: number;
  isCheapest: boolean;
  rankScore?: number;
  anomaly?: PriceAnomaly;
}

export interface PricePoint {
  date: string;
  [platform: string]: string | number;
}

export interface Substitute {
  id: number;
  medicine: Medicine;
  trustScore: number;
  saltMatchPct: number;
  savingsPct: number;
  unitPrice: number;
  explanation: string;
}

export interface DrugInteraction {
  id: string;
  medicineA: string;
  medicineB: string;
  severity: "low" | "moderate" | "high";
  summary: string;
  source: string;
  verified: boolean;
}

export interface MedicineDetail {
  medicine: Medicine;
  prices: PlatformPrice[];
  nppa?: { ceilingPerUnit: number; isSample: boolean; source: string };
  savingsVsHighest: number;
  history: PricePoint[];
  substitutes: Substitute[];
  interactions: DrugInteraction[];
}

export type PrescriptionStatus = "uploaded" | "ocr_processing" | "structuring" | "normalized" | "failed";

export interface PrescriptionItem {
  id: number;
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
  match: { status: "matched" | "low_confidence" | "no_match"; score: number; medicineId: number | null; medicineName: string | null };
  medicine?: Medicine | null;
}

export interface Prescription {
  id: number;
  status: PrescriptionStatus;
  createdAt: string;
  error: string | null;
  ocr: { provider: string | null; confidence: number | null };
  items: PrescriptionItem[];
  unparsedLines: string[];
  interactions: DrugInteraction[];
  uncheckedItems: number;
  disclaimer: string;
}

export interface WatchlistItem {
  id: number;
  medicineId: number;
  medicine: Medicine;
  currentPrice: number | null;
  targetPrice: number;
  createdAt: string;
}

export interface AlertEvent {
  id: number;
  medicine: Medicine;
  type: "price_drop" | "refill";
  triggeredPrice: number | null;
  channel: string;
  message: string;
  sentAt: string;
  read: boolean;
}

export interface Refill {
  id: number;
  medicineId: number;
  medicineName: string;
  intervalDays: number;
  nextReminderOn: string;
  isActive: boolean;
}

export interface ConsultResult {
  outcome: "emergency" | "see_doctor" | "self_care";
  message: string;
  redFlags: string[];
  conditions: { id: string; label: string; selfCare: string[]; seeDoctorAfterDays: number }[];
  otcOptions: Medicine[];
  disclaimer: string;
}

export interface Report {
  days: number;
  traffic: {
    activeUsers: number;
    searches: number;
    comparisonViews: number;
    clickOuts: number;
    prescriptionUploads: number;
    symptomSearches: number;
  };
  conversionRatePct: number;
  totalSavings: number;
  daily: { day: string; searches: number; comparisonViews: number; clickOuts: number }[];
  mostCompared: { name: string; count: number }[];
}

export interface Anomaly {
  id: number;
  medicineId: number;
  medicine: string;
  platform: string;
  sellingPrice: number;
  score: number;
  aboveCeiling: boolean;
  explanation: string;
  status: "pending_review" | "confirmed" | "dismissed";
  reviewNote: string | null;
  detectedAt: string;
}

export interface AdminUser {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  orgId: number | null;
  orgName: string | null;
  active: boolean;
  signupDate: string;
  watchlistCount: number;
}

export interface Organisation {
  id: number;
  name: string;
  orgType: "insurer" | "hospital" | "other";
  members: number;
}

export interface PharmacySource {
  id: number;
  name: string;
  slug: string;
  baseUrl: string;
  enabled: boolean;
  fetchMode: "static" | "browser";
  hasConnector: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
}
