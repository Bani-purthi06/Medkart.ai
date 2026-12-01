import type { PlatformPrice } from "@/types";
import { Card } from "@/components/ui/Card";
import { PriceTag } from "@/components/search/PriceTag";
import { CheapestBadge } from "./CheapestBadge";

export function PlatformCard({ price }: { price: PlatformPrice }) {
  return (
    <Card className={price.isCheapest ? "border-amber/60 p-4" : "p-4"}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-ink">{price.platformName}</h3>
          <p className="text-sm text-slate-500">{price.deliveryEta ? `${price.deliveryEta} delivery` : "Delivery not stated"}</p>
        </div>
        {price.isCheapest && <CheapestBadge />}
      </div>
      <div className="mt-4">
        <PriceTag price={price.sellingPrice} deltaPct={price.deltaPct} />
      </div>
    </Card>
  );
}
