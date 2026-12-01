import { AlertTriangle, ArrowUpDown, ExternalLink } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { errorMessage } from "@/api/client";
import { trackClick } from "@/api/medicines";
import type { PlatformPrice } from "@/types";
import { Button } from "@/components/ui/Button";
import { Table } from "@/components/ui/Table";
import { useUiStore } from "@/store/uiStore";
import { cn } from "@/utils/cn";
import { formatCurrency, timeAgo } from "@/utils/format";
import { CheapestBadge } from "./CheapestBadge";

type SortKey = "rankScore" | "platformName" | "sellingPrice" | "discountPct";

export function PriceTable({ prices }: { prices: PlatformPrice[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("rankScore");
  const addToast = useUiStore((state) => state.addToast);
  const sorted = useMemo(
    () =>
      [...prices].sort((a, b) => {
        if (sortKey === "platformName") return a.platformName.localeCompare(b.platformName);
        if (sortKey === "sellingPrice") return a.sellingPrice - b.sellingPrice;
        return (b[sortKey] ?? 0) - (a[sortKey] ?? 0);
      }),
    [prices, sortKey],
  );

  async function open(price: PlatformPrice) {
    // The tab is opened during the click so the browser does not block it.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await trackClick(price.medicineId, price.id);
      if (url && tab) tab.location.href = url;
      else {
        tab?.close();
        addToast({ tone: "info", message: "No pharmacy link is available for this price yet." });
      }
    } catch (error) {
      tab?.close();
      addToast({ tone: "error", message: errorMessage(error) });
    }
  }

  if (!prices.length) return <p className="p-6 text-center text-slate-500">No prices are available for this medicine yet.</p>;

  const columns: [SortKey, string][] = [
    ["platformName", "Platform"],
    ["sellingPrice", "Price"],
    ["discountPct", "Discount"],
  ];

  return (
    <>
    <p className="px-4 py-3 text-sm text-slate-600">
      Comparing {prices.length} {prices.length === 1 ? "pharmacy" : "pharmacies"}. Click a pharmacy to continue on its website, where you
      order and pay. Prices and delivery times here may be sample or out of date, so check the final price and delivery date there.
    </p>
    <Table>
      <thead>
        <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
          {columns.map(([key, label]) => (
            <th key={key} className="px-4 py-3">
              <button className="focus-ring inline-flex items-center gap-1 rounded" onClick={() => setSortKey(key)}>
                {label}
                <ArrowUpDown className="size-3" />
              </button>
            </th>
          ))}
          <th className="px-4 py-3">Delivery</th>
          <th className="px-4 py-3">Updated</th>
          <th className="px-4 py-3">Stock</th>
          <th className="px-4 py-3">
            <button className="focus-ring inline-flex items-center gap-1 rounded" onClick={() => setSortKey("rankScore")}>
              Rank <ArrowUpDown className="size-3" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((price) => (
          <Fragment key={price.id}>
            <tr
              className={cn(
                "border-b border-slate-100",
                price.isCheapest && "bg-amber/10",
                !price.inStock && "opacity-50",
              )}
            >
              <td className="px-4 py-4 font-semibold text-ink">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="focus-ring rounded underline-offset-4 hover:text-orange-600 hover:underline disabled:no-underline"
                    disabled={!price.inStock}
                    onClick={() => open(price)}
                  >
                    {price.platformName}
                  </button>
                  {price.isCheapest && <CheapestBadge />}
                </div>
              </td>
              <td className="px-4 py-4">
                <span className="block font-bold">{formatCurrency(price.sellingPrice)}</span>
                <span className="text-xs text-slate-500">
                  {price.packSize}
                  {price.unitPrice !== undefined && ` · ${formatCurrency(price.unitPrice)}/unit`}
                </span>
              </td>
              <td className="px-4 py-4">
                {price.discountPct > 0 ? `${Math.round(price.discountPct)}%` : "-"}
                <span className="block text-xs text-slate-500">MRP {formatCurrency(price.mrp)}</span>
              </td>
              <td className="px-4 py-4 text-slate-600">{price.deliveryEta ?? "Not stated"}</td>
              <td className="px-4 py-4 text-xs text-slate-500">{price.fetchedAt ? timeAgo(price.fetchedAt) : "-"}</td>
              <td className="px-4 py-4">
                <span className={price.inStock ? "text-mint" : "text-coral"}>{price.inStock ? "In stock" : "Out of stock"}</span>
              </td>
              <td className="px-4 py-4">
                <Button
                  variant="secondary"
                  disabled={!price.inStock}
                  icon={<ExternalLink className="size-4" />}
                  onClick={() => open(price)}
                >
                  Go to pharmacy
                </Button>
              </td>
            </tr>
            {price.anomaly && (
              <tr className="border-b border-slate-100 bg-coral/5">
                <td colSpan={7} className="px-4 py-3 text-sm text-coral">
                  <span className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span>{price.anomaly.explanation}</span>
                  </span>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </Table>
    </>
  );
}
