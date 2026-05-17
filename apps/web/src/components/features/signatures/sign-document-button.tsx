"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileSignature, Loader2 } from "lucide-react";
import { signDocumentAction } from "@/app/actions/signatures";

export function SignDocumentButton({ documentId }: Readonly<{ documentId: string }>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSign(): void {
    setError(null);
    startTransition(async () => {
      const result = await signDocumentAction(documentId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleSign}
        disabled={isPending}
        className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-400"
      >
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}
        {isPending ? "Firmando" : "Firmar documento"}
      </button>
      {error !== null ? <p className="max-w-xs text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
