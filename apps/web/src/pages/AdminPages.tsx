import { FormEvent, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import {
  addMedicine,
  addOrganisation,
  addSource,
  getAdminDashboard,
  getAnomalies,
  getCatalog,
  getOrganisations,
  getSources,
  getUsers,
  reviewAnomaly,
  setSourceEnabled,
  updateUser,
} from "@/api/admin";
import { errorMessage } from "@/api/client";
import { AdminSidebar } from "@/components/layout/AdminSidebar";
import { PageContainer } from "@/components/layout/PageContainer";
import { AnalyticsDashboard } from "@/components/admin/AnalyticsDashboard";
import { AnomalyMonitorPanel } from "@/components/admin/AnomalyMonitorPanel";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Table } from "@/components/ui/Table";
import { useAuth } from "@/hooks/useAuth";
import { useUiStore } from "@/store/uiStore";
import { formatDate, timeAgo } from "@/utils/format";
import type { Anomaly } from "@/types";

const select = "focus-ring rounded-xl border border-orange-200 bg-white px-2 py-1 text-sm";

function AdminShell({ kicker, title, action, children }: { kicker: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <PageContainer>
      <div className="md:flex md:gap-6">
        <AdminSidebar />
        <div className="min-w-0 flex-1">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">{kicker}</p>
              <h1 className="mt-2 text-3xl font-black text-ink">{title}</h1>
            </div>
            {action}
          </div>
          {children}
        </div>
      </div>
    </PageContainer>
  );
}

// Runs a change, refreshes the affected lists and reports the result.
function useChange(keys: string[]) {
  const queryClient = useQueryClient();
  const addToast = useUiStore((state) => state.addToast);
  return useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSuccess: () => {
      keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      addToast({ tone: "success", message: "Saved" });
    },
    onError: (error) => addToast({ tone: "error", message: errorMessage(error) }),
  });
}

function FormModal({
  title,
  fields,
  onSubmit,
  onClose,
}: {
  title: string;
  fields: { name: string; label: string; options?: string[]; optional?: boolean }[];
  onSubmit: (values: Record<string, string>) => void;
  onClose: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    onSubmit(Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim() !== "")));
  }
  return (
    <Modal open title={title} onClose={onClose}>
      <form onSubmit={submit} className="grid max-h-[70vh] gap-3 overflow-y-auto p-1">
        {fields.map((f) => (
          <label key={f.name} className="grid gap-1 text-sm font-semibold">
            {f.label}
            {f.options ? (
              <select name={f.name} className={select}>
                {f.options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <Input name={f.name} required={!f.optional} />
            )}
          </label>
        ))}
        <Button type="submit">Save</Button>
      </form>
    </Modal>
  );
}

export function AdminDashboardPage() {
  const [status, setStatus] = useState<Anomaly["status"]>("pending_review");
  const dashboard = useQuery({ queryKey: ["admin-dashboard"], queryFn: getAdminDashboard });
  const anomalies = useQuery({ queryKey: ["admin-anomalies", status], queryFn: () => getAnomalies(status) });
  const change = useChange(["admin-dashboard", "admin-anomalies"]);
  const data = dashboard.data;
  return (
    <AdminShell kicker="Operations center" title="Admin dashboard">
      {dashboard.error && <p className="text-coral">{errorMessage(dashboard.error)}</p>}
      {!data ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Medicines tracked", data.counts.medicines],
              ["Active accounts", data.counts.activeAccounts],
              ["Open price anomalies", data.counts.openAnomalies],
            ].map(([label, value]) => (
              <Card key={label} className="p-5">
                <p className="text-sm text-slate-500">{label}</p>
                <strong className="mt-2 block text-3xl text-ink">{value}</strong>
              </Card>
            ))}
          </div>
          <AnalyticsDashboard report={data.report} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black text-ink">Price anomaly review</h2>
            <select aria-label="Review status" className={select} value={status} onChange={(e) => setStatus(e.target.value as Anomaly["status"])}>
              <option value="pending_review">Waiting for review</option>
              <option value="confirmed">Confirmed</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
          <AnomalyMonitorPanel anomalies={anomalies.data ?? []} onReview={(id, next) => change.mutate(() => reviewAnomaly(id, next))} />
        </div>
      )}
    </AdminShell>
  );
}

export function AdminCatalogPage() {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const { data = [] } = useQuery({ queryKey: ["catalog"], queryFn: getCatalog });
  const change = useChange(["catalog"]);
  const rows = data.filter((m) =>
    `${m.medicineName} ${m.brandName} ${m.salts.map((s) => s.saltName).join(" ")}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <AdminShell
      kicker="Medicine intelligence"
      title="Catalog"
      action={
        <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          Add medicine
        </Button>
      }
    >
      <Input placeholder="Search catalog" aria-label="Search catalog" className="mb-4" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Card className="overflow-x-auto p-2">
        <Table>
          <thead>
            <tr className="border-b text-xs uppercase text-slate-500">
              {["Name", "Brand", "Form", "Salts", "Rx"].map((h) => (
                <th key={h} className="px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-b border-slate-100">
                <td className="px-4 py-3 font-semibold">{m.medicineName}</td>
                <td className="px-4 py-3">{m.brandName}</td>
                <td className="px-4 py-3">{m.dosageForm}</td>
                <td className="px-4 py-3">{m.salts.map((s) => s.saltName).join(", ")}</td>
                <td className="px-4 py-3">{m.isRxOnly ? "Required" : "OTC"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {adding && (
        <FormModal
          title="Add medicine"
          onClose={() => setAdding(false)}
          fields={[
            { name: "medicineName", label: "Medicine name" },
            { name: "brandName", label: "Brand" },
            { name: "saltName", label: "Salt" },
            { name: "strength", label: "Strength (e.g. 500 mg)" },
            { name: "dosageForm", label: "Form", options: ["Tablet", "Capsule", "Syrup", "Sachet", "Lozenge"] },
            { name: "rx", label: "Prescription needed?", options: ["Yes", "No"] },
            { name: "manufacturer", label: "Manufacturer", optional: true },
            { name: "useCase", label: "Used for", optional: true },
          ]}
          onSubmit={({ rx, ...values }) => {
            change.mutate(() => addMedicine({ ...values, isRxOnly: rx !== "No" }));
            setAdding(false);
          }}
        />
      )}
    </AdminShell>
  );
}

export function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [addingOrg, setAddingOrg] = useState(false);
  const { user } = useAuth();
  const { data = [] } = useQuery({ queryKey: ["users", search], queryFn: () => getUsers(search) });
  const { data: orgs = [] } = useQuery({ queryKey: ["organisations"], queryFn: getOrganisations });
  const change = useChange(["users", "organisations"]);
  return (
    <AdminShell
      kicker="Access management"
      title="Users"
      action={
        <Button icon={<Plus className="size-4" />} onClick={() => setAddingOrg(true)}>
          Add organisation
        </Button>
      }
    >
      <p className="mb-3 text-sm text-slate-500">
        Organisations: {orgs.map((o) => `${o.name} (${o.members})`).join(", ") || "none yet"}
      </p>
      <Input placeholder="Search by name or email" aria-label="Search users" className="mb-4" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Card className="overflow-x-auto p-2">
        <Table>
          <thead>
            <tr className="border-b text-xs uppercase text-slate-500">
              {["Name", "Email", "Signup", "Organisation", "Role", "Access"].map((h) => (
                <th key={h} className="px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((u) => (
              <tr key={u.id} className="border-b border-slate-100">
                <td className="px-4 py-3 font-semibold">{u.fullName}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{formatDate(u.signupDate)}</td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Organisation of ${u.email}`}
                    className={select}
                    value={u.orgId ?? ""}
                    onChange={(e) => {
                      // Read now: the request runs later, after React has reset the dropdown to the old value.
                      const orgId = e.target.value ? Number(e.target.value) : null;
                      change.mutate(() => updateUser(u.id, { orgId }));
                    }}
                  >
                    <option value="">None</option>
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <select
                    aria-label={`Role of ${u.email}`}
                    className={select}
                    value={u.role}
                    disabled={u.id === user?.id}
                    onChange={(e) => {
                      const role = e.target.value;
                      change.mutate(() => updateUser(u.id, { role }));
                    }}
                  >
                    <option value="customer">Customer</option>
                    <option value="org_admin">Organisation admin</option>
                    <option value="platform_admin">Platform admin</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <Button variant="secondary" disabled={u.id === user?.id} onClick={() => change.mutate(() => updateUser(u.id, { active: !u.active }))}>
                    {u.active ? "Deactivate" : "Reactivate"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {addingOrg && (
        <FormModal
          title="Add organisation"
          onClose={() => setAddingOrg(false)}
          fields={[
            { name: "name", label: "Name" },
            { name: "orgType", label: "Type", options: ["insurer", "hospital", "other"] },
          ]}
          onSubmit={(v) => {
            change.mutate(() => addOrganisation({ name: v.name, orgType: v.orgType }));
            setAddingOrg(false);
          }}
        />
      )}
    </AdminShell>
  );
}

export function AdminScrapersPage() {
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: ["sources"], queryFn: getSources });
  const change = useChange(["sources"]);
  return (
    <AdminShell
      kicker="Data sources"
      title="Pharmacy sources"
      action={
        <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          Add pharmacy
        </Button>
      }
    >
      {data && !data.liveFetchEnabled && (
        <Card className="mb-4 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Live fetching is off on the server (LIVE_FETCH_ENABLED=false). Prices shown are stored ones.
        </Card>
      )}
      <div className="grid gap-4">
        {data?.items.map((s) => (
          <Card key={s.slug} className="grid gap-4 p-5 lg:grid-cols-[1fr_1fr_auto]">
            <div>
              <h2 className="font-bold text-ink">
                {s.name} {!s.enabled && <span className="text-sm font-normal text-slate-400">(hidden)</span>}
              </h2>
              <p className="break-all text-sm text-slate-500">{s.baseUrl}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span>Type: {s.fetchMode}</span>
              <span>Connector: {s.hasConnector ? "ready" : "not built"}</span>
              <span>Last run: {s.lastRunAt ? timeAgo(s.lastRunAt) : "never"}</span>
              <span>Last success: {s.lastSuccessAt ? timeAgo(s.lastSuccessAt) : "never"}</span>
              {s.lastError && <span className="col-span-2 text-coral">{s.lastError}</span>}
            </div>
            <Button variant="secondary" onClick={() => change.mutate(() => setSourceEnabled(s.slug, !s.enabled))}>
              {s.enabled ? "Disable" : "Enable"}
            </Button>
          </Card>
        ))}
      </div>
      {adding && (
        <FormModal
          title="Add pharmacy"
          onClose={() => setAdding(false)}
          fields={[
            { name: "name", label: "Name" },
            { name: "slug", label: "Short id (lowercase, e.g. zepto)" },
            { name: "baseUrl", label: "Website (https://...)" },
            { name: "fetchMode", label: "Page type", options: ["static", "browser"] },
          ]}
          onSubmit={(v) => {
            change.mutate(() => addSource({ name: v.name, slug: v.slug, baseUrl: v.baseUrl, fetchMode: v.fetchMode }));
            setAdding(false);
          }}
        />
      )}
    </AdminShell>
  );
}
