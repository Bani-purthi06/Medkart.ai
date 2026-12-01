import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { errorMessage } from "@/api/client";
import { getMedicine } from "@/api/medicines";
import { PageContainer } from "@/components/layout/PageContainer";
import { AddRefillButton } from "@/components/watchlist/AddRefillButton";
import { AddToWatchlistButton } from "@/components/watchlist/AddToWatchlistButton";
import { DrugInteractionWarningBanner } from "@/components/search/DrugInteractionWarningBanner";
import { GenericSubstituteCard } from "@/components/search/GenericSubstituteCard";
import { NppaComplianceBadge } from "@/components/search/NppaComplianceBadge";
import { PriceTrendChart } from "@/components/search/PriceTrendChart";
import { RxBadge } from "@/components/search/RxBadge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { LivePrices } from "@/features/comparison-results/LivePrices";
import { PriceTable } from "@/features/comparison-results/PriceTable";
import { formatCurrency } from "@/utils/format";

export function MedicineDetailPage() {
  const { id = "" } = useParams();
  const { data, isLoading, error } = useQuery({ queryKey: ["medicine", id], queryFn: () => getMedicine(Number(id)) });
  if (isLoading)
    return (
      <PageContainer>
        <Skeleton className="mb-4 h-32" />
        <Skeleton className="h-80" />
      </PageContainer>
    );
  if (!data)
    return (
      <PageContainer>
        <Card className="p-8 text-center text-coral">{errorMessage(error, "Could not load this medicine.")}</Card>
      </PageContainer>
    );
  const { medicine, prices, history, substitutes, interactions, nppa, savingsVsHighest } = data;
  const best = prices.find((price) => price.isCheapest);
  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Medicine intelligence</p>
          <h1 className="mt-2 text-3xl font-black text-ink">{medicine.medicineName}</h1>
          <p className="mt-1 text-slate-500">
            {[medicine.brandName, medicine.dosageForm, medicine.strength, medicine.manufacturer].filter(Boolean).join(" | ")}
          </p>
          {medicine.useCase && <p className="mt-1 text-slate-600">Used for: {medicine.useCase}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <RxBadge required={medicine.isRxOnly} />
            <NppaComplianceBadge ceiling={nppa?.ceilingPerUnit} unitPrice={best?.unitPrice} sample={nppa?.isSample} />
          </div>
          {savingsVsHighest > 0 && (
            <p className="mt-3 font-semibold text-mint">
              Save {formatCurrency(savingsVsHighest)} by choosing the cheapest over the most expensive.
            </p>
          )}
        </div>
        {best && (
          <div className="flex flex-wrap gap-2">
            <AddToWatchlistButton medicineId={medicine.id} currentPrice={best.sellingPrice} />
            <AddRefillButton medicineId={medicine.id} />
          </div>
        )}
      </div>
      <div className="grid gap-5">
        <LivePrices medicineId={medicine.id} medicineName={medicine.medicineName} />
        <Card className="overflow-x-auto p-2">
          <PriceTable prices={prices} />
        </Card>
        <DrugInteractionWarningBanner interactions={interactions} />
        <PriceTrendChart data={history} />
        <section>
          <h2 className="mb-3 text-xl font-black text-ink">Salt composition</h2>
          <div className="flex flex-wrap gap-2">
            {medicine.salts.map((salt) => (
              <span key={salt.id} className="rounded-full border border-orange-100 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-800">
                {[salt.saltName, salt.saltStrength ?? medicine.strength, salt.therapeuticClass].filter(Boolean).join(" | ")}
              </span>
            ))}
          </div>
        </section>
        {substitutes.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-black text-ink">Cheaper generic substitutes</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {substitutes.map((item) => (
                <GenericSubstituteCard key={item.id} substitute={item} />
              ))}
            </div>
          </section>
        )}
        <p className="text-xs text-slate-500">
          Prices may have changed since they were last updated. Do not change medicines without asking your doctor or pharmacist.
        </p>
      </div>
    </PageContainer>
  );
}
