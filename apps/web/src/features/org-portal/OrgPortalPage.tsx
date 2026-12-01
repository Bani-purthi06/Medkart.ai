import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getOrganisations, getOrgSummary } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { AnalyticsDashboard } from "@/components/admin/AnalyticsDashboard";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/hooks/useAuth";

export function OrgPortalPage() {
  const { isAdmin } = useAuth();
  const [orgId, setOrgId] = useState<number>();
  // Platform admins choose an organisation; organisation admins always see their own.
  const orgs = useQuery({ queryKey: ["organisations"], queryFn: getOrganisations, enabled: isAdmin });
  const summary = useQuery({ queryKey: ["org-summary", orgId], queryFn: () => getOrgSummary(orgId), enabled: !isAdmin || orgId !== undefined });

  return (
    <PageContainer>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">For insurers and hospitals</p>
      <h1 className="mb-5 mt-2 text-3xl font-black text-ink">{summary.data?.organisation.name ?? "Organisation portal"}</h1>
      {isAdmin && (
        <select
          aria-label="Organisation"
          className="focus-ring mb-5 rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm"
          value={orgId ?? ""}
          onChange={(e) => setOrgId(e.target.value ? Number(e.target.value) : undefined)}
        >
          <option value="">Choose an organisation</option>
          {orgs.data?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
      {summary.isError && <Card className="p-5 text-coral">{errorMessage(summary.error)}</Card>}
      {summary.isFetching && !summary.data && <Skeleton className="h-72" />}
      {summary.data && (
        <div className="grid gap-4">
          <Card className="p-4 text-sm text-slate-600">
            {summary.data.organisation.members} member(s). Only combined figures are shown; no individual or medicine-level data.
          </Card>
          {summary.data.report ? <AnalyticsDashboard report={summary.data.report} /> : <Card className="p-5">{summary.data.note}</Card>}
        </div>
      )}
    </PageContainer>
  );
}
