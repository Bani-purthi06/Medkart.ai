import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getAlerts, markAlertRead } from "@/api/watchlist";
import { PageContainer } from "@/components/layout/PageContainer";
import { AlertsFeed } from "@/components/watchlist/AlertsFeed";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

export function AlertsPage() {
  const [type, setType] = useState("all");
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["alerts"], queryFn: getAlerts, refetchInterval: 60_000 });
  const visible = data.filter((alert) => type === "all" || alert.type === type);
  return (
    <PageContainer narrow>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Stay informed</p>
          <h1 className="mt-2 text-3xl font-black text-ink">Alerts</h1>
        </div>
        <select aria-label="Alert type" className="focus-ring rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">All alerts</option>
          <option value="price_drop">Price drops</option>
          <option value="refill">Refills</option>
        </select>
      </div>
      {isLoading ? (
        <Skeleton className="h-72" />
      ) : visible.length ? (
        <AlertsFeed
          alerts={visible}
          onOpen={(alert) => {
            if (!alert.read) markAlertRead(alert.id).then(() => queryClient.invalidateQueries({ queryKey: ["alerts"] }));
          }}
        />
      ) : (
        <Card className="p-8 text-center text-slate-500">No alerts yet. Add a target price or a refill reminder to get notified.</Card>
      )}
    </PageContainer>
  );
}
