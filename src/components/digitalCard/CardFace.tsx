import type { ReactNode } from "react";
import { PersonAvatar } from "@/components/PersonAvatar";
import type { PublicCardView } from "@/lib/digitalCard";

/** **وجهُ البطاقة الرقمية** — واحدٌ للزائر في `/c/[id]` ولصاحبها في معاينة إعدادها، فلا يختلف ما يراه عمّا يُعرض.
 *  لا يعرف شيئاً عن رقم واتساب: لا يصله أصلاً (`PublicCardView`). */
export function CardFace({
  view,
  locale,
  photoSrc,
  children,
}: {
  view: PublicCardView;
  locale: "ar" | "en";
  photoSrc: string | null;
  children?: ReactNode;
}) {
  const accent = view.department?.colorHex ?? "#C34900";
  const bio = locale === "en" ? (view.bioEn ?? view.bioAr) : (view.bioAr ?? view.bioEn);
  return (
    <article className="dcard" style={{ ["--dcard-accent" as string]: accent }} data-digital-card>
      <div className="dcard__band" aria-hidden="true" />
      <div className="dcard__body">
        <PersonAvatar
          src={photoSrc}
          name={view.fullName}
          gender={view.gender}
          color={view.department?.colorHex ?? null}
          className="dcard__avatar h-24 w-24"
          textClassName="text-3xl"
        />
        <h1 className="mt-3 text-2xl font-extrabold leading-tight">{view.fullName}</h1>
        {view.title && <p className="mt-1 text-sm font-semibold text-black/70">{view.title}</p>}
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-black/55">
          {view.department && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: view.department.colorHex }} />
              {view.department.name}
            </span>
          )}
          {view.employeeId && (
            <span dir="ltr" className="font-bold tracking-wide">
              {view.employeeId}
            </span>
          )}
        </p>
        {bio && <p className="mx-auto mt-4 max-w-sm whitespace-pre-line text-sm leading-relaxed text-black/75">{bio}</p>}
        {children && <div className="mt-5 flex w-full flex-col gap-2.5">{children}</div>}
      </div>
    </article>
  );
}
