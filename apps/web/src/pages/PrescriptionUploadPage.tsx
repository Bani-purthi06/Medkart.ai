import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { errorMessage } from "@/api/client";
import { listPrescriptions, uploadPrescription } from "@/api/prescriptions";
import { PageContainer } from "@/components/layout/PageContainer";
import { PrescriptionUploader } from "@/components/prescription/PrescriptionUploader";
import { Card } from "@/components/ui/Card";
import { useUiStore } from "@/store/uiStore";
import { formatDate } from "@/utils/format";

export function PrescriptionUploadPage() {
  const navigate = useNavigate();
  const addToast = useUiStore((state) => state.addToast);
  const { data = [] } = useQuery({ queryKey: ["prescriptions"], queryFn: listPrescriptions });
  return (
    <PageContainer narrow>
      <h1 className="mb-2 text-3xl font-black text-ink">Upload prescription</h1>
      <p className="mb-5 text-slate-500">
        Choose a clear photo. The image is read and then discarded; only the extracted text is saved. If AI reading is enabled on the
        server, the image is sent to an external AI provider to be read.
      </p>
      <PrescriptionUploader
        onUpload={async (file) => {
          try {
            const result = await uploadPrescription(file);
            // The picture stays in this browser tab only, so it can be shown beside the results.
            navigate(`/prescription/${result.id}`, { state: { imageUrl: URL.createObjectURL(file) } });
          } catch (error) {
            addToast({ tone: "error", message: errorMessage(error, "Upload failed. Try again.") });
          }
        }}
      />
      {data.length > 0 && (
        <Card className="mt-5 p-4">
          <h2 className="mb-2 font-bold text-ink">Previous uploads</h2>
          <ul className="grid gap-1 text-sm">
            {data.slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link className="focus-ring rounded font-semibold text-mint" to={`/prescription/${p.id}`}>
                  {formatDate(p.createdAt)}
                </Link>{" "}
                <span className="text-slate-500">{p.status === "normalized" ? "ready" : p.status.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </PageContainer>
  );
}
