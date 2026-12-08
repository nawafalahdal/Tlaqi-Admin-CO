import { formatDate } from "@/lib/format";
import type { Dictionary } from "@/i18n/dictionaries/ar";
import type { GeneralPlanProgress as Data } from "@/lib/progressLock";

/** **وصلنا إلى كم من خطة تلاقي العامة** — النسبةُ العامة وتحتها كلُّ قسمٍ بلونه، كما أُقفلت في اجتماع السبت.
 *  تُعرض للجميع (العضو والقائد والإدارة) بالأرقام نفسها: الشفافيةُ أن يرى كلٌّ ما يراه غيرُه.
 *  `tone="dark"` على بطاقة الهدف الداكنة في الرئيسية، و`"light"` في صفحات العمل. */
export function GeneralPlanProgress({ data, L, tone = "light" }: { data: Data; L: Dictionary["planProgress"]; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const muted = dark ? "ws-hero__muted" : "text-black/55";
  const faint = dark ? "ws-hero__faint" : "text-black/45";
  const track = dark ? "ws-hero__track" : "bg-black/[0.07]";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={`text-xs ${muted}`}>{L.overall}</p>
          <p className="text-4xl font-bold leading-none tabular-nums">{data.overall}٪</p>
        </div>
        <p className={`max-w-sm text-[11px] leading-relaxed ${faint}`}>
          {data.lastLockedAt ? L.lastLock.replace("{date}", formatDate(data.lastLockedAt)).replace("{by}", data.lastLockedBy ?? "—") : L.noLocksYet}
        </p>
      </div>
      <div className={`h-2.5 w-full overflow-hidden rounded-full ${track}`} role="progressbar" aria-valuenow={data.overall} aria-valuemin={0} aria-valuemax={100} aria-label={L.title}>
        <div className="h-full rounded-full" style={{ width: `${data.overall}%`, background: "#d86b2f" }} />
      </div>
      <p className={`text-[11px] ${faint}`}>{L.overallHint}</p>

      {data.departments.length === 0 ? (
        <p className={`text-xs ${muted}`}>{L.noDepartments}</p>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {data.departments.map((d) => (
            <li key={d.id} className="min-w-0">
              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: d.colorHex }} aria-hidden />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {d.percent === null ? <span className={faint}>{L.notLockedYet}</span> : <b>{d.percent}٪</b>}
                </span>
              </div>
              <div className={`h-2 w-full overflow-hidden rounded-full ${track}`} aria-hidden>
                <div className="h-full rounded-full ring-1 ring-inset ring-black/10" style={{ width: `${d.percent ?? 0}%`, background: d.colorHex }} />
              </div>
              {d.change !== null && d.change !== 0 && (
                <p className={`mt-0.5 text-[10px] ${faint}`}>
                  {L.change.replace("{sign}", d.change > 0 ? "+" : "−").replace("{n}", String(Math.abs(d.change)))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
