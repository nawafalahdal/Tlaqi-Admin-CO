import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getDictionary } from "@/i18n/server";
import { publicCardView, VISITOR_MESSAGE_MAX, VISITOR_NAME_MAX } from "@/lib/digitalCard";
import { CardFace } from "@/components/digitalCard/CardFace";

export const dynamic = "force-dynamic";

/** **الصفحةُ العامة للبطاقة الرقمية** — تُفتح بلمس وسم NFC أو مسح الرمز، بلا جلسة.
 *
 *  - خارج الوكيل (`proxy.ts` لا يطابق `/c`)، فلا تحويلَ إلى الدخول — و`/card/print` يبقى محمياً كما هو.
 *  - لا تُفهرَس (`robots`)، ومطفأةٌ أو لصاحبٍ غير فاعل ⇒ ٤٠٤ لا يميّز بين «غير موجودة» و«مطفأة».
 *  - نموذجُ الرسالة نموذجُ HTML عاديٌّ إلى `/c/[id]/send`: الخادمُ يتحقّق ثم يُحوِّل إلى `wa.me` — فرقمُ صاحبها لا
 *    يُكتب هنا ولا في شيفرة الصفحة، ولا تُخزَّن الرسالة. */
export async function generateMetadata({ params }: { params: Promise<{ publicId: string }> }): Promise<Metadata> {
  const { publicId } = await params;
  const view = await publicCardView(publicId);
  const t = getDictionary(await getLocale()).digitalCard;
  return {
    title: view ? `${view.fullName} — ${t.footer}` : t.notFoundTitle,
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
    referrer: "no-referrer",
  };
}

export default async function PublicCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { publicId } = await params;
  const view = await publicCardView(publicId);
  if (!view) notFound();
  const locale = await getLocale();
  const t = getDictionary(locale).digitalCard;
  const invalid = (await searchParams).e === "1";
  const base = `/c/${view.publicId}`;

  return (
    <main className="dcard-page">
      <CardFace view={view} locale={locale} photoSrc={view.hasPhoto ? `${base}/photo` : null}>
        <a href={`${base}/vcard`} className="dcard__action dcard__action--primary" data-save-contact>
          {t.saveContact}
        </a>
        {view.linkedinUrl && (
          <a href={view.linkedinUrl} target="_blank" rel="noopener noreferrer" className="dcard__action">
            LinkedIn
          </a>
        )}
        {view.email && (
          <a href={`mailto:${view.email}`} className="dcard__action" dir="ltr">
            {view.email}
          </a>
        )}
      </CardFace>

      {view.canMessage && (
        <section id="message" className="mx-auto mt-6 w-full max-w-[26rem] scroll-mt-6 rounded-3xl bg-[var(--surface)] p-5 ring-1 ring-black/[0.06]">
          <h2 className="text-base font-bold">{t.messageTitle}</h2>
          <p className="mt-1 text-xs leading-relaxed text-black/55">{t.messageHint}</p>
          {invalid && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {t.invalid}
            </p>
          )}
          <form method="post" action={`${base}/send`} className="mt-4 flex flex-col gap-3" data-card-message>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-black/70">{t.yourName}</span>
              <input name="name" required maxLength={VISITOR_NAME_MAX} autoComplete="name" className="min-h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-black/70">{t.yourOrg}</span>
              <input name="org" maxLength={VISITOR_NAME_MAX} autoComplete="organization" className="min-h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-black/70">{t.yourMessage}</span>
              <textarea name="message" required maxLength={VISITOR_MESSAGE_MAX} rows={4} className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm" />
            </label>
            <label className="flex items-start gap-2 text-xs leading-relaxed text-black/65">
              <input type="checkbox" name="consent" value="1" required className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t.consent}</span>
            </label>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="dcard__action dcard__action--wa">
              {t.send}
            </button>
          </form>
        </section>
      )}

      <p className="mt-8 text-center text-[11px] font-semibold tracking-wide text-black/40">{t.footer} · TLAQI</p>
    </main>
  );
}
