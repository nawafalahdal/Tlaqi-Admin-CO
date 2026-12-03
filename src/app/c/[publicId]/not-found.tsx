import { getLocale, getDictionary } from "@/i18n/server";

export default async function CardNotFound() {
  const t = getDictionary(await getLocale()).digitalCard;
  return (
    <main className="dcard-page flex items-center justify-center">
      <div className="mx-auto max-w-sm rounded-3xl bg-[var(--surface)] p-8 text-center ring-1 ring-black/[0.06]">
        <h1 className="text-xl font-bold">{t.notFoundTitle}</h1>
        <p className="mt-2 text-sm text-black/55">{t.notFoundBody}</p>
        <p className="mt-6 text-[11px] font-semibold tracking-wide text-black/40">{t.footer} · TLAQI</p>
      </div>
    </main>
  );
}
