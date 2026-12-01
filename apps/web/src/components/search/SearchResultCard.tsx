import { Link } from "react-router-dom";
import type { Medicine } from "@/types";
import { Card } from "@/components/ui/Card";
import { PriceTag } from "./PriceTag";
import { RxBadge } from "./RxBadge";

function sparkline(values: number[]) {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  return values.map((value, i) => `${(i * 120) / (values.length - 1)},${32 - ((value - min) / span) * 28}`).join(" ");
}

export function SearchResultCard({ medicine }: { medicine: Medicine }) {
  return (
    <Link to={`/medicine/${medicine.id}`} className="focus-ring block rounded-lg">
      <Card className="h-full p-4 hover:-translate-y-1 hover:shadow-soft active:scale-[0.99]">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-ink">{medicine.medicineName}</h3>
            <p className="text-sm text-slate-500">
              {medicine.brandName} | {medicine.strength}
            </p>
          </div>
          {medicine.lowestPrice === null ? (
            <span className="text-sm text-slate-500">No price</span>
          ) : (
            <PriceTag price={medicine.lowestPrice} />
          )}
        </div>
        {medicine.trend7d.length > 1 && (
          <div className="mb-4 h-10">
            <svg viewBox="0 0 120 36" className="h-full w-full" aria-hidden="true">
              <polyline fill="none" stroke="#f97316" strokeWidth="3" strokeLinecap="round" points={sparkline(medicine.trend7d)} />
            </svg>
          </div>
        )}
        <p className="mb-3 text-sm text-slate-600">{medicine.salts.map((salt) => salt.saltName).join(", ")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-orange-50 px-2 py-1 text-xs text-orange-700">{medicine.dosageForm}</span>
          <RxBadge required={medicine.isRxOnly} />
        </div>
      </Card>
    </Link>
  );
}
