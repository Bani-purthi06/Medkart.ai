import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { errorMessage } from "@/api/client";
import { searchMedicines } from "@/api/medicines";
import { PageContainer } from "@/components/layout/PageContainer";
import { MedicineSearchBar } from "@/components/search/MedicineSearchBar";
import { SearchResultCard } from "@/components/search/SearchResultCard";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";

export function SearchPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState("all");
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState("relevance");
  const q = params.get("q") ?? "";
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["search", q, form, inStock],
    queryFn: () => searchMedicines(q, { form, inStock }),
  });
  const results = [...(data?.items ?? [])].sort((a, b) =>
    sort === "price" ? (a.lowestPrice ?? Infinity) - (b.lowestPrice ?? Infinity) : 0,
  );
  const suggestions = data?.suggestions ?? [];

  return (
    <PageContainer>
      <div className="sticky top-16 z-20 -mx-4 border-b border-orange-100 bg-orange-50/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6">
        <MedicineSearchBar key={q} initialQuery={q} />
      </div>
      <div className="my-5 flex flex-wrap items-center gap-3">
        <select aria-label="Dosage form" className="focus-ring rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm text-slate-700" value={form} onChange={(event) => setForm(event.target.value)}>
          <option value="all">All forms</option>
          <option>Tablet</option>
          <option>Capsule</option>
          <option>Syrup</option>
          <option>Sachet</option>
          <option>Lozenge</option>
        </select>
        <label className="flex items-center gap-2 rounded-xl border border-orange-100 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
          <input type="checkbox" className="accent-orange-500" checked={inStock} onChange={(event) => setInStock(event.target.checked)} /> In stock only
        </label>
        <select aria-label="Sort results" className="focus-ring rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm text-slate-700" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="relevance">Relevance</option>
          <option value="price">Price low to high</option>
        </select>
      </div>
      {suggestions.length > 0 && (
        <p className="mb-4 text-sm text-slate-600">
          Did you mean{" "}
          {suggestions.map((s) => (
            <Link key={s.medicineId} className="mr-2 font-semibold text-mint" to={`/search?q=${encodeURIComponent(s.text)}`}>
              {s.text}
            </Link>
          ))}
        </p>
      )}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : isError ? (
        <Card className="p-6 text-center">
          <p className="mb-4 text-coral">{errorMessage(error, "Search failed.")}</p>
          <button className="font-semibold text-mint" onClick={() => refetch()}>
            Retry
          </button>
        </Card>
      ) : results.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((medicine) => (
            <SearchResultCard key={medicine.id} medicine={medicine} />
          ))}
        </div>
      ) : (
        <Card className="p-8 text-center">
          <h2 className="text-xl font-black text-ink">No medicines matched "{q}"</h2>
          <p className="mt-2 text-slate-500">Check the spelling, or search by the salt name.</p>
          <Link className="mt-4 inline-block font-semibold text-mint" to="/search?q=paracetamol">
            Try "paracetamol"
          </Link>
        </Card>
      )}
    </PageContainer>
  );
}
