import { FormEvent, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorMessage } from "@/api/client";
import { checkInteractions } from "@/api/medicines";
import { PageContainer } from "@/components/layout/PageContainer";
import { DrugInteractionWarningBanner } from "@/components/search/DrugInteractionWarningBanner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function InteractionCheckPage() {
  const [text, setText] = useState("");
  const check = useMutation({ mutationFn: checkInteractions });
  const result = check.data;

  function submit(event: FormEvent) {
    event.preventDefault();
    const names = text.split(/[\n,]+/).map((n) => n.trim()).filter((n) => n.length > 1);
    if (names.length) check.mutate(names.slice(0, 20));
  }

  return (
    <PageContainer narrow>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Safety check</p>
      <h1 className="mb-5 mt-2 text-3xl font-black text-ink">Drug interactions</h1>
      <Card className="p-5">
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 text-sm font-semibold">
            Medicines you take (one per line or separated by commas)
            <textarea
              className="focus-ring min-h-28 rounded-xl border border-slate-200 p-3 text-sm"
              required
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"Glycomet 500\nHifenac 100"}
            />
          </label>
          <Button type="submit" className="w-fit" disabled={check.isPending}>
            {check.isPending ? "Checking" : "Check"}
          </Button>
        </form>
      </Card>
      {check.isError && <p className="mt-4 text-coral">{errorMessage(check.error)}</p>}
      {result && (
        <div className="mt-5 grid gap-4" aria-live="polite">
          <p className="text-sm text-slate-600">Checked: {result.checked.map((m) => m.medicineName).join(", ") || "none"}</p>
          {result.unresolved.length > 0 && (
            <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <strong>Not checked:</strong>{" "}
              {result.unresolved.map((u) => (u.suggestion ? `${u.input} (did you mean ${u.suggestion}?)` : u.input)).join(", ")}
            </Card>
          )}
          <DrugInteractionWarningBanner interactions={result.interactions} />
          {result.interactions.length === 0 && <Card className="p-5 text-slate-700">No known interaction was found in our list.</Card>}
          <p className="text-xs text-slate-500">{result.disclaimer}</p>
        </div>
      )}
    </PageContainer>
  );
}
