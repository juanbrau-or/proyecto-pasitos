"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyHashButton({ hash }: Readonly<{ hash: string }>) {
  const [copied, setCopied] = useState(false);

  async function copyHash(): Promise<void> {
    await navigator.clipboard.writeText(hash);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <button
      type="button"
      onClick={copyHash}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-600 transition hover:bg-stone-100"
      aria-label={copied ? "Hash copiado" : "Copiar hash completo"}
      title={copied ? "Hash copiado" : "Copiar hash completo"}
    >
      {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}
