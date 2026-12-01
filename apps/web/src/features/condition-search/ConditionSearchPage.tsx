import { FormEvent, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { PhoneCall, Stethoscope } from "lucide-react";
import { errorMessage } from "@/api/client";
import { searchCondition } from "@/api/medicines";
import { PageContainer } from "@/components/layout/PageContainer";
import { SearchResultCard } from "@/components/search/SearchResultCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";

const tone = {
  emergency: "border-red-300 bg-red-50",
  see_doctor: "border-amber-300 bg-amber-50",
  self_care: "border-orange-100 bg-white",
};
const title = { emergency: "Get medical help now", see_doctor: "Please see a doctor", self_care: "Self-care may help" };

export function ConditionSearchPage() {
  const [symptoms, setSymptoms] = useState("");
  const [age, setAge] = useState("");
  const [duration, setDuration] = useState("");
  const [pregnant, setPregnant] = useState(false);
  const search = useMutation({ mutationFn: searchCondition });
  const result = search.data;

  function submit(event: FormEvent) {
    event.preventDefault();
    search.mutate({
      symptoms,
      age: Number(age),
      durationDays: duration ? Number(duration) : undefined,
      pregnantOrBreastfeeding: pregnant || undefined,
    });
  }

  return (
    <PageContainer narrow>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Basic guidance, non-prescription only</p>
      <h1 className="mb-2 mt-2 text-3xl font-black text-ink">Symptom check</h1>
      <p className="mb-5 text-slate-500">
        For minor complaints only. This is not a diagnosis. In an emergency call 112. Your description is not saved.
      </p>
      <Card className="p-5">
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 text-sm font-semibold">
            Describe your symptoms
            <textarea
              className="focus-ring min-h-24 rounded-xl border border-slate-200 p-3 text-sm"
              required
              minLength={3}
              maxLength={500}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="For example: mild fever and headache"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              Age of the person
              <Input type="number" min={0} max={120} required value={age} onChange={(e) => setAge(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              Days with symptoms (optional)
              <Input type="number" min={0} max={365} value={duration} onChange={(e) => setDuration(e.target.value)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-orange-500" checked={pregnant} onChange={(e) => setPregnant(e.target.checked)} />
            Pregnant or breastfeeding
          </label>
          <Button type="submit" className="w-fit" disabled={search.isPending} icon={<Stethoscope className="size-4" />}>
            {search.isPending ? "Checking" : "Check symptoms"}
          </Button>
        </form>
      </Card>

      {search.isError && <p className="mt-4 text-coral">{errorMessage(search.error)}</p>}

      {result && (
        <div className="mt-5 grid gap-4" aria-live="polite">
          <Card className={`p-5 ${tone[result.outcome]}`}>
            <h2 className="text-xl font-black text-ink">{title[result.outcome]}</h2>
            <p className="mt-2 text-slate-700">{result.message}</p>
            {result.outcome === "emergency" && (
              <a href="tel:112" className="mt-4 inline-flex items-center gap-2 rounded-md bg-red-600 px-4 py-2 font-bold text-white">
                <PhoneCall className="size-4" /> Call 112
              </a>
            )}
          </Card>
          {result.outcome === "self_care" &&
            result.conditions.map((c) => (
              <Card key={c.id} className="p-5">
                <h3 className="font-bold text-ink">{c.label}</h3>
                <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
                  {c.selfCare.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                  <li>See a doctor if it lasts more than {c.seeDoctorAfterDays} day(s).</li>
                </ul>
              </Card>
            ))}
          {result.otcOptions.length > 0 && (
            <section>
              <h3 className="mb-3 text-lg font-black text-ink">Non-prescription options</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {result.otcOptions.map((medicine) => (
                  <SearchResultCard key={medicine.id} medicine={medicine} />
                ))}
              </div>
              <p className="mt-2 text-sm text-slate-500">Ask a pharmacist before taking any medicine.</p>
            </section>
          )}
          <p className="text-xs text-slate-500">{result.disclaimer}</p>
        </div>
      )}
    </PageContainer>
  );
}
