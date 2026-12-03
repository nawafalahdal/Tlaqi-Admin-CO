"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { guardAction } from "@/lib/actionGuard";
import { fmt } from "@/i18n/fmt";
import { resetDigitalCardLinkAction as resetDigitalCardLinkAction__server } from "./actions";

const resetDigitalCardLinkAction = guardAction(resetDigitalCardLinkAction__server);

/** Web NFC — Chrome على Android وحده يكتب الوسوم؛ وغيرُه يُرشَد إلى تطبيق كتابة */
type NdefWriter = { write: (msg: { records: { recordType: string; data: string }[] }) => Promise<void> };
const noop = () => () => {};
const hasNfc = () => typeof window !== "undefined" && "NDEFReader" in window;

export function CardShare({ url, enabled, qrSvg }: { url: string; enabled: boolean; qrSvg: string }) {
  const t = useTranslations().digitalCard;
  const nfcSupported = useSyncExternalStore(noop, hasNfc, () => false);
  const [copied, setCopied] = useState(false);
  const [nfc, setNfc] = useState<{ tone: "info" | "ok" | "err"; text: string } | null>(null);
  const [reset, resetAction, resetting] = useActionState<{ error: string | null; reset?: boolean }, FormData>(resetDigitalCardLinkAction, {
    error: null,
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function downloadQr() {
    const blob = new Blob([qrSvg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tlaqi-card-qr.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function writeNfc() {
    if (!hasNfc()) {
      setNfc({ tone: "err", text: t.nfcUnsupported });
      return;
    }
    setNfc({ tone: "info", text: t.nfcHold });
    try {
      const Reader = (window as unknown as { NDEFReader: new () => NdefWriter }).NDEFReader;
      await new Reader().write({ records: [{ recordType: "url", data: url }] });
      setNfc({ tone: "ok", text: t.nfcDone });
    } catch (e) {
      setNfc({ tone: "err", text: fmt(t.nfcFail, e instanceof Error ? e.message : String(e)) });
    }
  }

  const toneCls = { info: "bg-sky-50 text-sky-900", ok: "bg-emerald-50 text-emerald-800", err: "bg-amber-50 text-amber-900" } as const;

  return (
    <div className="flex flex-col gap-4" data-card-share>
      {!enabled && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t.disabledShare}</p>}

      <div className="flex flex-col gap-2">
        <code dir="ltr" className="block break-all rounded-xl bg-black/[0.04] px-3 py-2 text-xs" data-card-url>
          {url}
        </code>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="wizard-btn-2">
            {copied ? t.copied : t.copy}
          </button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="wizard-btn-2">
            {t.open}
          </a>
        </div>
      </div>

      <div className="flex items-start gap-4">
        <div className="dcard-qr w-32 shrink-0 rounded-xl bg-white p-2 ring-1 ring-black/10" aria-label="QR" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <div className="flex flex-col gap-2 text-xs text-black/55">
          <p>{t.qrHint}</p>
          <button type="button" onClick={downloadQr} className="wizard-btn-2 self-start">
            {t.downloadQr}
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-black/[0.03] p-3">
        <h3 className="text-sm font-bold">{t.nfcTitle}</h3>
        <p className="mt-1 text-xs leading-relaxed text-black/55">{nfcSupported ? t.nfcSteps : t.nfcUnsupported}</p>
        {nfcSupported && (
          <button type="button" onClick={writeNfc} className="btn-brand mt-3 min-h-10 rounded-xl px-4 text-sm font-semibold" data-nfc-write>
            {t.nfcWrite}
          </button>
        )}
        {nfc && <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${toneCls[nfc.tone]}`}>{nfc.text}</p>}
      </div>

      <details className="rounded-2xl border border-black/10 p-3">
        <summary className="cursor-pointer text-sm font-semibold">{t.resetTitle}</summary>
        <form action={resetAction} className="mt-2 flex flex-col gap-2">
          <p className="text-xs leading-relaxed text-black/55">{t.resetHint}</p>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" name="confirm" required className="h-4 w-4" />
            {t.resetConfirm}
          </label>
          {reset.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{reset.error}</p>}
          {reset.reset && !reset.error && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{t.resetDone}</p>}
          <button type="submit" disabled={resetting} className="wizard-btn-2 self-start disabled:opacity-60">
            {t.resetDo}
          </button>
        </form>
      </details>
    </div>
  );
}
