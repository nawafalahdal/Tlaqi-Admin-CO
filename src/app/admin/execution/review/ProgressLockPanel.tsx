"use client";

import { useState, useTransition } from "react";
import { lockWeekProgressAction as lockWeekProgressAction__server } from "../actions";
import { Button } from "@/components/ui";
import type { themeFromColor } from "@/lib/brand";
import { useTranslations } from "@/i18n/LocaleProvider";
import { guardAction } from "@/lib/actionGuard";

const lockWeekProgressAction = guardAction(lockWeekProgressAction__server);

export type LockRow = {
  id: string;
  name: string;
  colorHex: string;
  /** ما يقترحه النظامُ مما أقفله القائد — `null`: لا مهامَّ مربوطةً بالخطة العامة */
  suggested: number | null;
  verifiedTasks: number;
  eligibleTasks: number;
  /** ما أُقفل لهذا الأسبوع إن أُقفل */
  lockedThisWeek: number | null;
  lockedNote: string | null;
  /** آخرُ ما أُقفل قبل ذلك — بدايةُ الحقل حين لا مقترَح */
  lastLocked: number | null;
};

/** **قفلُ تقدّم الأسبوع** في اجتماع السبت — مسؤولُ المتابعة والتشغيل يعتمد نسبةَ كل قسم أو يعدّلها بسببها ثم يُقفل.
 *  والخادمُ يُعيد الفحصَ كلَّه (`lockWeekProgress`): الحدود، والسببُ عند المخالفة، والصلاحية. */
export function ProgressLockPanel({ rows, theme }: { rows: LockRow[]; theme: ReturnType<typeof themeFromColor> }) {
  const L = useTranslations().planProgress;
  const [pending, start] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, String(r.lockedThisWeek ?? r.suggested ?? r.lastLocked ?? 0)]))
  );
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.id, r.lockedNote ?? ""])));
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const differs = (r: LockRow) => r.suggested !== null && Number(values[r.id]) !== r.suggested;

  function submit() {
    start(async () => {
      setError(null);
      setMessage(null);
      const res = await lockWeekProgressAction(
        rows.map((r) => ({ departmentId: r.id, percent: Number(values[r.id]), note: differs(r) ? notes[r.id] : null }))
      );
      if (res.error) setError(res.error);
      else setMessage(res.message ?? null);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold">{L.lockTitle}</h2>
        <p className="mt-1 text-xs leading-relaxed text-black/55">{L.lockHint}</p>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-xl bg-black/[0.03] p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: r.colorHex }} aria-hidden />
                  {r.name}
                </p>
                <p className="mt-0.5 text-[11px] text-black/55">
                  {r.suggested === null
                    ? L.noSuggestion
                    : L.suggested.replace("{n}", String(r.suggested)).replace("{v}", String(r.verifiedTasks)).replace("{e}", String(r.eligibleTasks))}
                </p>
                {r.lockedThisWeek !== null && (
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-800">{L.lockedThisWeek.replace("{n}", String(r.lockedThisWeek))}</p>
                )}
              </div>
              <label className="flex items-center gap-1.5 text-sm">
                <span className="sr-only">{L.percentLabel.replace("{name}", r.name)}</span>
                <input
                  id={`lock-${r.id}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  value={values[r.id]}
                  onChange={(e) => setValues((v) => ({ ...v, [r.id]: e.target.value }))}
                  className="w-20 rounded-lg border border-black/15 bg-white px-2 py-1.5 text-center text-base tabular-nums outline-none focus:border-black/40"
                />
                <span aria-hidden>٪</span>
              </label>
            </div>
            {differs(r) && (
              <label className="mt-2 flex flex-col gap-1 text-xs">
                <span className="font-semibold text-black/70">{L.noteLabel}</span>
                <textarea
                  id={`lock-note-${r.id}`}
                  rows={2}
                  value={notes[r.id]}
                  placeholder={L.notePlaceholder}
                  onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                  className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black/40"
                />
              </label>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">✓ {message}</p>}
      <div>
        <Button theme={theme} disabled={pending || rows.length === 0} onClick={submit}>
          {pending ? L.locking : L.lockButton}
        </Button>
      </div>
    </div>
  );
}
