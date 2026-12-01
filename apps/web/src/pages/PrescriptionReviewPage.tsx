import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import { errorMessage } from "@/api/client";
import { searchMedicines } from "@/api/medicines";
import { getPrescription, setItemMedicine } from "@/api/prescriptions";
import { PageContainer } from "@/components/layout/PageContainer";
import { DrugInteractionWarningBanner } from "@/components/search/DrugInteractionWarningBanner";
import { PrescriptionItemRow } from "@/components/prescription/PrescriptionItemRow";
import { OcrProcessingStatus } from "@/components/prescription/OcrProcessingStatus";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUiStore } from "@/store/uiStore";

export function PrescriptionReviewPage() {
  const { id = "" } = useParams();
  const imageUrl = (useLocation().state as { imageUrl?: string } | null)?.imageUrl;
  const addToast = useUiStore((state) => state.addToast);
  const queryClient = useQueryClient();
  const key = ["prescription", id];
  const { data, error } = useQuery({
    queryKey: key,
    queryFn: () => getPrescription(Number(id)),
    // Keep asking until the server has finished reading the image.
    refetchInterval: (query) => (["normalized", "failed"].includes(query.state.data?.status ?? "") ? false : 1500),
  });
  const { data: catalog } = useQuery({ queryKey: ["catalog-options"], queryFn: () => searchMedicines("", { track: false }) });
  const choose = useMutation({
    mutationFn: (v: { itemId: number; medicineId: number }) => setItemMedicine(Number(id), v.itemId, v.medicineId),
    onSuccess: (updated) => queryClient.setQueryData(key, updated),
    onError: (e) => addToast({ tone: "error", message: errorMessage(e) }),
  });

  if (error)
    return (
      <PageContainer>
        <Card className="p-8 text-center text-coral">{errorMessage(error)}</Card>
      </PageContainer>
    );
  if (!data || !["normalized", "failed"].includes(data.status))
    return (
      <PageContainer>
        <OcrProcessingStatus />
        <Skeleton className="mt-5 h-96" />
      </PageContainer>
    );

  return (
    <PageContainer>
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">AI prescription reader</p>
        <h1 className="mt-2 text-3xl font-black text-ink">Review results</h1>
        <p className="text-slate-500">
          Check every line against your paper prescription. Reading can be wrong, especially for handwriting.
        </p>
      </div>
      {data.status === "failed" ? (
        <Card className="p-8 text-center">
          <p className="font-bold text-coral">We could not read this prescription.</p>
          <p className="mt-1 text-slate-500">{data.error}</p>
          <Link to="/prescription/upload" className="mt-4 inline-block font-semibold text-mint">
            Upload another photo
          </Link>
        </Card>
      ) : (
        <>
          <DrugInteractionWarningBanner interactions={data.interactions} />
          {data.uncheckedItems > 0 && (
            <p className="mt-3 text-sm font-semibold text-coral">
              {data.uncheckedItems} medicine(s) are not yet confirmed and were not checked for interactions.
            </p>
          )}
          <div className={`mt-5 grid gap-5 ${imageUrl ? "lg:grid-cols-[0.85fr_1.15fr]" : ""}`}>
            {imageUrl && (
              <Card className="overflow-hidden">
                <img src={imageUrl} alt="Original prescription" className="w-full object-contain" />
              </Card>
            )}
            <div className="grid content-start gap-3">
              {data.items.length === 0 && <Card className="p-5 text-slate-500">No medicine lines were recognised.</Card>}
              {data.items.map((item) => (
                <PrescriptionItemRow
                  key={item.id}
                  item={item}
                  catalog={catalog?.items ?? []}
                  onChoose={(medicineId) => choose.mutate({ itemId: item.id, medicineId })}
                />
              ))}
              {data.unparsedLines.length > 0 && (
                <Card className="p-4">
                  <h2 className="font-bold text-ink">Other text on the prescription</h2>
                  <ul className="mt-2 text-sm text-slate-500">
                    {data.unparsedLines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">{data.disclaimer}</p>
        </>
      )}
    </PageContainer>
  );
}
