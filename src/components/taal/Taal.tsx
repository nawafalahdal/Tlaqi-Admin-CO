"use client";

import { startTransition, useActionState, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SparkIcon } from "../icons";
import { useLocale, useTranslations } from "@/i18n/LocaleProvider";
import { guardAction } from "@/lib/actionGuard";
import {
  askTaalAction as askTaalAction__server,
  draftTaalAction as draftTaalAction__server,
  submitTaalAction as submitTaalAction__server,
  myTaalReportsAction as myTaalReportsAction__server,
  type TaalReport,
  type TaalSubmitState,
} from "@/app/taal/actions";
import { confirmImprovementAction as confirmImprovementAction__server } from "@/app/improve/actions";
import type { TaalAnswer } from "@/lib/taal/assistant";

// فشلُ نقل الإجراء (نسخةٌ سابقة أو انقطاع) يُعاد خطأً في مكانه لا صفحةَ خطأ (`lib/actionGuard`)
const askTaalAction = guardAction(askTaalAction__server);
const draftTaalAction = guardAction(draftTaalAction__server);
const submitTaalAction = guardAction(submitTaalAction__server);
const myTaalReportsAction = guardAction(myTaalReportsAction__server);
const confirmImprovementAction = guardAction(confirmImprovementAction__server);

/** **«تال» — المساعد الذكي.** زرٌّ عائمٌ واحد في مكان «تحسين» نفسه وبمقاسه، يفتح لوحةً بثلاثة أبواب:
 *  اسأل عن خدمة، أبلغ عن مشكلة، اقترح فكرة — و«بلاغاتي» حيث يتابع صاحبُ البلاغ حالته ويَشهد بالإصلاح.
 *
 *  - **الصلاحياتُ في الخادم:** اللوحةُ لا تعرف دورَ أحد؛ تسأل، والخادمُ يُجيب بما يملكه صاحبُ الجلسة وحده.
 *  - **التحقّقُ في مكانه وبلغة الواجهة:** لا فقاعاتِ المتصفّح الإنجليزية (`noValidate`)، والخطأُ تحت حقله.
 *  - **اللوحةُ لا تحبس من فتحها:** `Escape` والنقرُ خارجها يُغلقانها، والتركيزُ يعود إلى الزر.
 *  - **تُفتح من خارجها:** رابطٌ فيه `?taal=mine|ask|report|idea` (تنبيهُ «إصلاحٌ ينتظر تجربتك» مثلاً)،
 *    أو حدثُ `taal:open` — فلا يحتاج أحدٌ صفحةً إدارية ليتابع بلاغه. */

type View = "home" | "ask" | "report" | "idea" | "done" | "mine";
const VIEWS: readonly View[] = ["home", "ask", "report", "idea", "done", "mine"];
export const TAAL_OPEN_EVENT = "taal:open";

type Turn =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; answer?: TaalAnswer; error?: boolean };

export function Taal({ userName, aiReady }: { userName: string; aiReady: boolean }) {
  const L = useTranslations().taal;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("home");
  const [context, setContext] = useState("");
  const [doneNumber, setDoneNumber] = useState<number | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const openerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const pathname = usePathname();

  /** ما يعرفه المتصفّحُ ولا يعرفه صاحبُ الملاحظة — معدوداً، ويُقرأ لحظةَ الفتح */
  const readContext = useCallback(
    () =>
      JSON.stringify({
        path: pathname ?? "",
        viewport: `${window.innerWidth}×${window.innerHeight}`,
        theme: document.documentElement.dataset.theme ?? "light",
        locale: document.documentElement.lang || "ar",
        agent: navigator.userAgent.slice(0, 180),
      }),
    [pathname]
  );

  const openAt = useCallback(
    (v: View) => {
      setContext(readContext());
      setView(v);
      setOpen(true);
    },
    [readContext]
  );

  const close = useCallback(() => {
    setOpen(false);
    openerRef.current?.focus();
  }, []);

  // الفتحُ من رابطٍ (`?taal=mine`) أو من حدثٍ في الصفحة
  useEffect(() => {
    let pending: number | undefined;
    const fromUrl = new URLSearchParams(window.location.search).get("taal");
    if (fromUrl && (VIEWS as readonly string[]).includes(fromUrl)) {
      // يُفتح بعد أول رسمٍ لا أثناءه. والرابطُ يُزال من العنوان **عند الفتح** لا قبله: فلو أُلغي
      // الموعدُ (إعادةُ تركيب الأثر) بقي الرابطُ ليقرأه التركيبُ التالي — ولا يُعيد الفتحَ بعد تحديث.
      pending = window.setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("taal");
        window.history.replaceState(window.history.state, "", url.toString());
        openAt(fromUrl as View);
      }, 0);
    }
    const onOpen = (e: Event) => {
      const v = (e as CustomEvent<{ view?: string }>).detail?.view;
      openAt(v && (VIEWS as readonly string[]).includes(v) ? (v as View) : "home");
    };
    window.addEventListener(TAAL_OPEN_EVENT, onOpen);
    return () => {
      window.clearTimeout(pending);
      window.removeEventListener(TAAL_OPEN_EVENT, onOpen);
    };
  }, [openAt]);

  // التركيزُ إلى أول ما يُكتب أو يُختار في كل شاشة، وEscape يُغلق من أي موضع
  useEffect(() => {
    if (!open) return;
    const target = panelRef.current?.querySelector<HTMLElement>("[data-autofocus], textarea, input:not([type=hidden]):not([type=file]), .taal-option");
    target?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, view, close]);

  const first = userName.trim().split(/\s+/)[0] ?? "";
  const titleOf: Record<View, string> = {
    home: L.name,
    ask: L.optAsk,
    report: L.reportTitle,
    idea: L.ideaTitle,
    done: L.name,
    mine: L.mine,
  };

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => openAt("home")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={L.fabAria}
        title={L.fabAria}
        // `improve-btn` مِقبضٌ ثابتٌ يُنتقى به في الفحص، و`improve-fab` مكانُ الزر ومقاسُه كما كانا
        className="improve-btn improve-fab taal-fab"
        data-taal-fab
      >
        <SparkIcon className="improve-btn__spark" />
        <span className="improve-fab__label">{L.fab}</span>
      </button>

      {open && (
        <div
          className="taal-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div ref={panelRef} className="taal-panel" data-taal-view={view}>
            <header className="taal-head">
              {view !== "home" && view !== "done" ? (
                <button type="button" onClick={() => setView("home")} className="taal-icon-btn" aria-label={L.back} title={L.back}>
                  <span aria-hidden className="taal-back-glyph">›</span>
                </button>
              ) : (
                <span className="taal-badge" aria-hidden>
                  <SparkIcon />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="taal-title">{titleOf[view]}</h2>
                <p className="taal-sub">{view === "home" ? L.tagline : `${L.name} · ${L.tagline}`}</p>
              </div>
              <button type="button" onClick={close} className="taal-icon-btn" aria-label={L.close} title={L.close}>
                <span aria-hidden>✕</span>
              </button>
            </header>

            <div className="taal-body">
              {view === "home" && <Home first={first} onPick={setView} />}
              {view === "ask" && <Ask turns={turns} setTurns={setTurns} path={pathname ?? null} onReport={() => setView("report")} />}
              {(view === "report" || view === "idea") && (
                <ReportFlow
                  key={view}
                  kind={view === "idea" ? "idea" : "bug"}
                  aiReady={aiReady}
                  context={context}
                  path={pathname ?? ""}
                  onDone={(n) => {
                    setDoneNumber(n);
                    setView("done");
                  }}
                />
              )}
              {view === "done" && doneNumber != null && (
                <div className="taal-done" role="status">
                  <p className="taal-done__title">{L.doneTitle}</p>
                  <p className="taal-done__body">{L.doneBody.replace("{n}", String(doneNumber))}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" data-autofocus onClick={() => setView("mine")} className="btn-brand taal-btn">
                      {L.mine}
                    </button>
                    <button type="button" onClick={() => setView("home")} className="taal-btn taal-btn--ghost">
                      {L.doneHome}
                    </button>
                  </div>
                </div>
              )}
              {view === "mine" && <Mine />}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── البداية: ثلاثةُ أبوابٍ لا غير ────────────────────────────────────────

function Home({ first, onPick }: { first: string; onPick: (v: View) => void }) {
  const L = useTranslations().taal;
  const options: { v: View; title: string; hint: string; glyph: ReactNode }[] = [
    { v: "ask", title: L.optAsk, hint: L.optAskHint, glyph: <GlyphAsk /> },
    { v: "report", title: L.optReport, hint: L.optReportHint, glyph: <GlyphBug /> },
    { v: "idea", title: L.optIdea, hint: L.optIdeaHint, glyph: <GlyphIdea /> },
  ];
  return (
    <div className="flex flex-col gap-4">
      <p className="taal-greeting">{L.greeting.replace("{name}", first)}</p>
      <ul className="flex flex-col gap-2.5" role="list">
        {options.map((o) => (
          <li key={o.v}>
            <button type="button" className="taal-option" onClick={() => onPick(o.v)} data-taal-option={o.v}>
              <span className="taal-option__glyph" aria-hidden>{o.glyph}</span>
              <span className="min-w-0 flex-1 text-start">
                <span className="taal-option__title">{o.title}</span>
                <span className="taal-option__hint">{o.hint}</span>
              </span>
              <span className="taal-option__chev" aria-hidden>‹</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onPick("mine")} className="taal-link" data-taal-mine>
        {L.mine}
      </button>
      <p className="taal-fine">{L.privacy}</p>
    </div>
  );
}

// ── اسأل عن خدمة ─────────────────────────────────────────────────────────

function Ask({
  turns,
  setTurns,
  path,
  onReport,
}: {
  turns: Turn[];
  setTurns: (fn: (t: Turn[]) => Turn[]) => void;
  path: string | null;
  onReport: () => void;
}) {
  const L = useTranslations().taal;
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    logRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [turns, pending]);

  const send = async (q: string) => {
    const question = q.trim();
    if (question.length < 2 || pending) {
      if (question.length < 2) setErr(L.tooShort);
      return;
    }
    setErr(null);
    setPending(true);
    setText("");
    const history = turns.map((t) => ({ role: t.role, text: t.text })).slice(-6);
    setTurns((t) => [...t, { role: "user", text: question }]);
    const res = await askTaalAction({ question, history, path });
    setPending(false);
    if (!res || "error" in res) {
      setTurns((t) => [...t, { role: "assistant", text: (res && "error" in res && res.error) || L.askError, error: true }]);
      return;
    }
    setTurns((t) => [...t, { role: "assistant", text: res.answer, answer: res }]);
  };

  const notice = (n: TaalAnswer["notice"]) => (n === "ai_off" ? L.noticeAiOff : n === "quota" ? L.noticeQuota : n === "ai_error" ? L.noticeError : null);

  return (
    <div className="taal-ask">
      {turns.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="taal-bubble taal-bubble--taal">{L.askEmpty}</p>
          <div className="flex flex-wrap gap-2">
            {L.examples.split("|").map((ex) => (
              <button key={ex} type="button" className="taal-chip" onClick={() => send(ex)}>
                {ex}
              </button>
            ))}
          </div>
          <button type="button" onClick={onReport} className="taal-link">
            {L.optReport}
          </button>
        </div>
      ) : (
        <ol ref={logRef} className="taal-log" aria-live="polite">
          {turns.map((t, i) =>
            t.role === "user" ? (
              <li key={i} className="taal-bubble taal-bubble--me" dir="auto">
                <span className="sr-only">{L.you}: </span>
                {t.text}
              </li>
            ) : (
              <li key={i} className={`taal-bubble taal-bubble--taal${t.error ? " taal-bubble--error" : ""}`}>
                <span className="sr-only">{L.name}: </span>
                <p className="whitespace-pre-line" dir="auto">{t.text}</p>
                {t.answer && t.answer.actions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {t.answer.actions.map((a) => (
                      <Link key={a.id} href={a.href} className="taal-action" data-taal-action={a.id} prefetch={false}>
                        {a.title} <span aria-hidden>‹</span>
                      </Link>
                    ))}
                  </div>
                )}
                {t.answer && t.answer.restricted.length > 0 && (
                  <div className="taal-restricted">
                    <p className="font-bold">{L.restrictedTitle}</p>
                    {t.answer.restricted.map((r) => (
                      <p key={r.id} data-taal-restricted={r.id}>{L.restrictedOwner.replace("{title}", r.title).replace("{owner}", r.owner)}</p>
                    ))}
                  </div>
                )}
                {t.answer && notice(t.answer.notice) && <p className="taal-notice">{notice(t.answer.notice)}</p>}
              </li>
            )
          )}
          {pending && (
            <li className="taal-bubble taal-bubble--taal taal-typing" aria-label={L.askThinking}>
              <span /> <span /> <span />
            </li>
          )}
        </ol>
      )}

      {err && <p id="taal-q-err" role="alert" className="taal-err">{err}</p>}
      <form
        className="taal-compose"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <label className="sr-only" htmlFor="taal-q">{L.askPlaceholder}</label>
        <textarea
          id="taal-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(text);
            }
          }}
          rows={2}
          maxLength={1000}
          placeholder={L.askPlaceholder}
          className="taal-input"
          dir="auto"
          aria-invalid={!!err}
          aria-describedby={err ? "taal-q-err" : undefined}
        />
        <button type="submit" disabled={pending} className="btn-brand taal-send">
          {pending ? L.askThinking : L.askSend}
        </button>
      </form>
    </div>
  );
}

// ── أبلغ عن مشكلة / اقترح فكرة ───────────────────────────────────────────

type Fields = {
  title: string;
  note: string;
  location: string;
  expected: string;
  actual: string;
  problem: string;
  solution: string;
  impact: string;
};
const EMPTY: Fields = { title: "", note: "", location: "", expected: "", actual: "", problem: "", solution: "", impact: "" };
const MAX_BYTES = 2_000_000;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

/** صورةٌ أكبر من الحدّ تُصغَّر في المتصفّح (JPEG بأقصى ضلع ١٩٢٠) قبل أن تُرفع — لقطاتُ الجوال كبيرة */
async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_BYTES) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= MAX_BYTES) return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
  }
  return file;
}

function ReportFlow({
  kind,
  aiReady,
  context,
  path,
  onDone,
}: {
  kind: "bug" | "idea";
  aiReady: boolean;
  context: string;
  path: string;
  onDone: (n: number) => void;
}) {
  const L = useTranslations().taal;
  const isIdea = kind === "idea";
  // مع الذكاء الاصطناعي يبدأ بكلامه الحرّ ثم يُرتَّب؛ وبدونه يبدأ بالحقول مباشرةً
  const [step, setStep] = useState<"free" | "form" | "review">(aiReady ? "free" : "form");
  const [sub, setSub] = useState<"bug" | "confusing">("bug");
  const [free, setFree] = useState("");
  const [arranging, setArranging] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [f, setF] = useState<Fields>({ ...EMPTY, location: isIdea ? "" : path });
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [state, action, pending] = useActionState<TaalSubmitState, FormData>(submitTaalAction, { error: null });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ticketNumber) onDone(state.ticketNumber);
  }, [state.ticketNumber, onDone]);

  const set = (k: keyof Fields) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const arrange = async () => {
    if (free.trim().length < 5) {
      setHint(L.tooShort);
      return;
    }
    setArranging(true);
    setHint(null);
    const res = await draftTaalAction({ kind: isIdea ? "idea" : sub, text: free, path });
    setArranging(false);
    const d = res && "draft" in res ? res.draft : null;
    if (d) {
      setF({
        title: d.title,
        note: d.description || free.trim(),
        location: d.location || (isIdea ? "" : path),
        expected: d.expected,
        actual: d.actual,
        problem: d.problem,
        solution: d.solution,
        impact: d.impact,
      });
      setHint(L.arranged);
    } else {
      setF((x) => ({ ...x, note: free.trim() }));
      setHint(L.arrangeFailed);
    }
    setStep("form");
  };

  const validate = () => {
    const e: Partial<Record<keyof Fields, string>> = {};
    if (!f.title.trim()) e.title = L.required;
    if (f.note.trim().length < 5) e.note = f.note.trim() ? L.tooShort : L.required;
    setErrors(e);
    const firstBad = Object.keys(e)[0];
    if (firstBad) formRef.current?.querySelector<HTMLElement>(`[name="${firstBad}"]`)?.focus();
    return !firstBad;
  };

  const pick = async (picked: File | undefined) => {
    setFileErr(null);
    if (!picked) return;
    if (!TYPES.includes(picked.type)) {
      setFileErr(L.fileType);
      return;
    }
    const small = await shrink(picked).catch(() => picked);
    if (small.size > MAX_BYTES) {
      setFileErr(L.fileTooBig);
      return;
    }
    setFile(small);
  };

  const submit = () => {
    const fd = new FormData();
    fd.set("kind", isIdea ? "idea" : sub);
    fd.set("context", context);
    for (const [k, v] of Object.entries(f)) fd.set(k, v);
    if (file) fd.set("attachment", file);
    startTransition(() => action(fd));
  };

  if (step === "free") {
    return (
      <div className="flex flex-col gap-3">
        {!isIdea && <SubKind sub={sub} setSub={setSub} />}
        <Field label={isIdea ? L.freeLabelIdea : L.freeLabel}>
          <textarea
            value={free}
            onChange={(e) => setFree(e.target.value)}
            rows={5}
            maxLength={2000}
            placeholder={isIdea ? L.freePlaceholderIdea : L.freePlaceholder}
            className="taal-input"
            dir="auto"
            data-autofocus
          />
        </Field>
        {hint && <p role="alert" className="taal-err">{hint}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={arrange} disabled={arranging} className="btn-brand taal-btn" data-taal-arrange>
            {arranging ? L.arranging : L.arrange}
          </button>
          <button
            type="button"
            onClick={() => {
              setF((x) => ({ ...x, note: x.note || free.trim() }));
              setStep("form");
            }}
            className="taal-btn taal-btn--ghost"
          >
            {L.manual}
          </button>
        </div>
        <p className="taal-fine">{L.privacy}</p>
      </div>
    );
  }

  if (step === "review") {
    const pairs: [string, string][] = isIdea
      ? [
          [L.fProblem, f.problem],
          [L.fSolution, f.solution],
          [L.fImpact, f.impact],
          [L.fSection, f.location],
        ]
      : [
          [L.fLocation, f.location],
          [L.fExpected, f.expected],
          [L.fActual, f.actual],
        ];
    const rows = ([[L.fTitle, f.title], [L.fDesc, f.note], ...pairs] as [string, string][]).filter(([, v]) => v.trim());
    return (
      <div className="flex flex-col gap-3" data-taal-review>
        <p className="taal-greeting">{L.reviewTitle}</p>
        <p className="taal-fine">{L.reviewHint}</p>
        <dl className="taal-review">
          {!isIdea && (
            <div>
              <dt>{L.typeLabel}</dt>
              <dd>{sub === "bug" ? L.typeBug : L.typeConfusing}</dd>
            </div>
          )}
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd dir="auto">{v}</dd>
            </div>
          ))}
          {file && (
            <div>
              <dt>{L.fAttachment}</dt>
              <dd>{L.reviewAttachment.replace("{name}", file.name)}</dd>
            </div>
          )}
        </dl>
        {state.error && <p role="alert" className="taal-err">{state.error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={submit} disabled={pending} className="btn-brand taal-btn" data-autofocus data-taal-submit>
            {pending ? L.sending : L.submit}
          </button>
          <button type="button" onClick={() => setStep("form")} disabled={pending} className="taal-btn taal-btn--ghost">
            {L.edit}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) setStep("review");
      }}
    >
      {hint && <p role="status" className="taal-notice">{hint}</p>}
      {!isIdea && <SubKind sub={sub} setSub={setSub} />}
      <TextField name="title" label={L.fTitle} value={f.title} onChange={set("title")} error={errors.title} placeholder={isIdea ? L.fTitlePhIdea : L.fTitlePh} max={160} />
      <TextField name="note" label={L.fDesc} value={f.note} onChange={set("note")} error={errors.note} placeholder={isIdea ? L.fDescPhIdea : L.fDescPh} max={2000} multiline />
      {isIdea ? (
        <>
          <TextField name="problem" label={L.fProblem} value={f.problem} onChange={set("problem")} optional multiline />
          <TextField name="solution" label={L.fSolution} value={f.solution} onChange={set("solution")} optional multiline />
          <TextField name="impact" label={L.fImpact} value={f.impact} onChange={set("impact")} optional multiline />
          <TextField name="location" label={L.fSection} value={f.location} onChange={set("location")} optional max={300} />
        </>
      ) : (
        <>
          <TextField name="location" label={L.fLocation} value={f.location} onChange={set("location")} optional max={300} />
          <TextField name="expected" label={L.fExpected} value={f.expected} onChange={set("expected")} optional multiline />
          <TextField name="actual" label={L.fActual} value={f.actual} onChange={set("actual")} optional multiline />
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="taal-label">
          {L.fAttachment} <span className="taal-optional">({L.optional})</span>
        </span>
        {file ? (
          <div className="taal-file">
            <span className="truncate" dir="ltr">{file.name}</span>
            <button type="button" onClick={() => setFile(null)} className="taal-link">{L.removeFile}</button>
          </div>
        ) : (
          <label className="taal-file taal-file--pick">
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} data-taal-file />
            <span>{L.chooseFile}</span>
          </label>
        )}
        <span className="taal-fine">{L.fAttachmentHint}</span>
        {fileErr && <p role="alert" className="taal-err">{fileErr}</p>}
      </div>
      <button type="submit" className="btn-brand taal-btn" data-taal-review-btn>
        {L.review}
      </button>
    </form>
  );
}

function SubKind({ sub, setSub }: { sub: "bug" | "confusing"; setSub: (s: "bug" | "confusing") => void }) {
  const L = useTranslations().taal;
  return (
    <div role="radiogroup" aria-label={L.typeLabel} className="improve-kinds taal-kinds">
      {(
        [
          ["bug", L.typeBug],
          ["confusing", L.typeConfusing],
        ] as const
      ).map(([k, label]) => (
        <button key={k} type="button" role="radio" aria-checked={sub === k} onClick={() => setSub(k)} className="improve-kinds__item">
          {label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="taal-label">{label}</span>
      {children}
    </label>
  );
}

function TextField({
  name,
  label,
  value,
  onChange,
  error,
  placeholder,
  optional,
  multiline,
  max = 1000,
}: {
  name: keyof Fields;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  placeholder?: string;
  optional?: boolean;
  multiline?: boolean;
  max?: number;
}) {
  const L = useTranslations().taal;
  const id = `taal-f-${name}`;
  const common = {
    id,
    name,
    value,
    maxLength: max,
    placeholder,
    dir: "auto" as const,
    className: "taal-input",
    "aria-invalid": !!error,
    "aria-describedby": error ? `${id}-err` : undefined,
  };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="taal-label">
        {label} {optional && <span className="taal-optional">({L.optional})</span>}
      </label>
      {multiline ? <textarea {...common} rows={3} onChange={(e) => onChange(e.target.value)} /> : <input {...common} onChange={(e) => onChange(e.target.value)} />}
      {error && (
        <p id={`${id}-err`} role="alert" className="taal-err">
          {error}
        </p>
      )}
    </div>
  );
}

// ── بلاغاتي ومقترحاتي ────────────────────────────────────────────────────

function Mine() {
  const L = useTranslations().taal;
  const { locale } = useLocale();
  const [rows, setRows] = useState<TaalReport[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await myTaalReportsAction();
    if (Array.isArray(res)) setRows(res);
    else setFailed(true);
  }, []);

  useEffect(() => {
    // الجلبُ عند فتح الشاشة — والحالةُ تُحدَّث بعد عودة الرد، لا متزامنةً مع الرسم
    let live = true;
    void myTaalReportsAction().then((res) => {
      if (!live) return;
      if (Array.isArray(res)) setRows(res);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const stateLabel: Record<string, string> = {
    new: L.stateNew,
    triaged: L.stateTriaged,
    in_progress: L.stateInProgress,
    awaiting_user: L.stateAwaiting,
    resolved: L.stateResolved,
    closed: L.stateClosed,
  };
  const kindLabel: Record<string, string> = { bug: L.optReport, confusing: L.typeConfusing, idea: L.optIdea };
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-SA-u-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Riyadh" });

  const confirm = async (id: string, verified: boolean) => {
    setBusy(id);
    setErr(null);
    const fd = new FormData();
    fd.set("ticketId", id);
    fd.set("verified", verified ? "yes" : "no");
    const res = await confirmImprovementAction({ error: null }, fd);
    setBusy(null);
    if (res?.error) setErr(res.error || L.confirmError);
    else await load();
  };

  if (failed)
    return (
      <div className="flex flex-col gap-2">
        <p role="alert" className="taal-err">{L.mineFailed}</p>
        <button type="button" className="taal-btn taal-btn--ghost" onClick={() => void load()}>{L.back}</button>
      </div>
    );
  if (!rows) return <p className="taal-fine" role="status">{L.mineLoading}</p>;
  if (rows.length === 0) return <p className="taal-fine">{L.mineEmpty}</p>;
  return (
    <ul className="flex flex-col gap-2.5" data-taal-mine-list>
      {err && <li role="alert" className="taal-err">{err}</li>}
      {rows.map((r) => (
        <li key={r.id} className="taal-report" data-state={r.state}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="taal-report__num" dir="ltr">#{r.number}</span>
            <span className="taal-pill" data-tone={r.state === "awaiting_user" ? "action" : r.state === "resolved" ? "ok" : "neutral"}>{stateLabel[r.state] ?? r.state}</span>
            <span className="taal-fine">{kindLabel[r.kind] ?? r.kind} · {fmt.format(new Date(r.createdAt))}</span>
          </div>
          <p className="taal-report__subject" dir="auto">{r.subject.replace(/^[^:]+:\s*/, "")}</p>
          {r.state === "awaiting_user" && (
            <>
              {r.resolutionNote && <p className="taal-fine">{L.fixedNote.replace("{note}", r.resolutionNote)}</p>}
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" disabled={busy === r.id} onClick={() => void confirm(r.id, true)} className="btn-brand taal-btn" data-taal-confirm="yes">
                  {L.confirmFixed}
                </button>
                <button type="button" disabled={busy === r.id} onClick={() => void confirm(r.id, false)} className="taal-btn taal-btn--ghost" data-taal-confirm="no">
                  {L.confirmNotFixed}
                </button>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

// ── رموزُ الأبواب الثلاثة ────────────────────────────────────────────────

const svg = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
function GlyphAsk() {
  return (
    <svg {...svg}>
      <path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.1-4.6A8.5 8.5 0 1 1 21 12Z" />
      <path d="M9.8 9.6a2.3 2.3 0 1 1 3.4 2c-.7.4-1.2.9-1.2 1.7M12 16.3h.01" />
    </svg>
  );
}
function GlyphBug() {
  return (
    <svg {...svg}>
      <path d="M12 3.5 2.8 19.5h18.4L12 3.5Z" />
      <path d="M12 10v4.5M12 17.2h.01" />
    </svg>
  );
}
function GlyphIdea() {
  return (
    <svg {...svg}>
      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
    </svg>
  );
}
