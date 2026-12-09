"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";

/** **ضبطُ الصورة قبل حفظها** — حجمُها وموضعُها داخل إطارٍ مربّع (طلب المؤسس، ديسمبر ٢٠٢٦).
 *
 *  الخادمُ يُوحّد كلَّ صورةٍ مربّعاً بلا قصّ (`normalizeAvatar` — `contain`)، فما يُقصّ هنا هو ما يُرى في كل مكان:
 *  الهيكل، والبطاقة التعريفية، والملف. فيرى صاحبُها الإطارَ نفسَه ويختار ما فيه:
 *  - **السحب** يُحرّك الصورة (بالإصبع أو الفأرة أو الأسهم)، و**الشريط** (أو + و−) يُكبّرها ويُصغّرها.
 *  - «الصورة كاملة» يُظهرها كلَّها (ما حولها شفّاف)، و«ملء الإطار» يملؤه بها.
 *  - **خلفيةُ الإطار لونُ قسمه**: الصورةُ المفرَّغة يظهر خلفها كما ستظهر في الهيكل والبطاقة — فيرى الفرقَ قبل الحفظ.
 *  وما يُصدَّر مربّعٌ ١٠٢٤ بصيغة WebP يحفظ الشفافية (`exportCrop`)، والخادمُ يتحقّق ويُوحّد بعده كما كان. */

/** ضلعُ الإطار في الحساب — والعرضُ يتبعه بالنسبة (`--crop`) */
const VIEW = 256;
const OUT = 1024;
const MAX_ZOOM = 4;

export type CropState = { zoom: number; x: number; y: number };

export type Img = { el: HTMLImageElement; w: number; h: number };

function baseScale(img: Img) {
  return Math.max(VIEW / img.w, VIEW / img.h); // «ملء الإطار»
}
function minZoom(img: Img) {
  return Math.min(VIEW / img.w, VIEW / img.h) / baseScale(img); // «الصورة كاملة» (≤ ١)
}
function clamp(img: Img, s: CropState): CropState {
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom(img), s.zoom));
  const scale = baseScale(img) * zoom;
  const lx = Math.abs(img.w * scale - VIEW) / 2;
  const ly = Math.abs(img.h * scale - VIEW) / 2;
  return { zoom, x: Math.min(lx, Math.max(-lx, s.x)), y: Math.min(ly, Math.max(-ly, s.y)) };
}
/** البدايةُ: يملأ الإطار، ومائلٌ إلى أعلى الصورة — حيث الوجه في أغلب الصور */
function initial(img: Img): CropState {
  const scale = baseScale(img);
  const ly = Math.max(0, (img.h * scale - VIEW) / 2);
  return clamp(img, { zoom: 1, x: 0, y: ly * 0.6 });
}

/** يرسم الإطارَ المختار في مربّعٍ ١٠٢٤ شفّافِ الأرضية — فيبقى المفرَّغُ مفرَّغاً */
export async function exportCrop(img: Img, s: CropState): Promise<File | null> {
  const canvas = document.createElement("canvas");
  canvas.width = OUT;
  canvas.height = OUT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const k = OUT / VIEW;
  const scale = baseScale(img) * s.zoom;
  const dw = img.w * scale * k;
  const dh = img.h * scale * k;
  ctx.clearRect(0, 0, OUT, OUT);
  ctx.drawImage(img.el, OUT / 2 + s.x * k - dw / 2, OUT / 2 + s.y * k - dh / 2, dw, dh);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/webp", 0.92));
  return blob ? new File([blob], "avatar.webp", { type: "image/webp" }) : null;
}

/** هل في الصورة شفافية؟ — عيّنةٌ مصغّرة تكفي: المفرَّغُ تظهر فيه بكسلاتٌ شفّافة حول الشخص */
export function hasTransparency(el: HTMLImageElement): boolean | null {
  try {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(el, 0, 0, 64, 64);
    const d = ctx.getImageData(0, 0, 64, 64).data;
    let clear = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) clear++;
    return clear > 64 * 64 * 0.02;
  } catch {
    return null;
  }
}

export function AvatarCropper({
  src,
  backdrop,
  onReady,
}: {
  /** رابطُ المعاينة المحلّية للملف المختار */
  src: string;
  /** لونُ القسم خلف الإطار — كما تظهر الصورةُ المفرَّغة في الهيكل والبطاقة */
  backdrop: string;
  /** يُبلَّغ بالصورة المحمّلة وحالة الضبط كلّما تغيّرت — ليُصدِّرها الحفظ */
  onReady: (img: Img | null, state: CropState | null) => void;
}) {
  const L = useTranslations().avatar;
  const [img, setImg] = useState<Img | null>(null);
  const [state, setState] = useState<CropState | null>(null);
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // ملفٌّ جديد يُركَّب له محرّرٌ جديد (`key` عند الاستعمال) — فلا حالةَ سابقةً تُصفَّر هنا
    let alive = true;
    const el = new Image();
    el.onload = () => {
      if (!alive) return;
      const loaded = { el, w: el.naturalWidth, h: el.naturalHeight };
      setImg(loaded);
      setState(initial(loaded));
    };
    el.onerror = () => alive && setFailed(true);
    el.src = src;
    return () => {
      alive = false;
    };
  }, [src]);

  useEffect(() => {
    onReady(img, state);
  }, [img, state, onReady]);

  const update = useCallback((next: (s: CropState) => CropState) => {
    setState((s) => (s && img ? clamp(img, next(s)) : s));
  }, [img]);

  /** العرضُ الفعليُّ للإطار ÷ ضلعُه في الحساب — ليتبع السحبُ الإصبعَ على أي شاشة */
  const ratio = () => (box.current ? box.current.clientWidth / VIEW : 1);

  if (failed) return <p className="text-xs text-red-700">{L.cropFailed}</p>;
  if (!img || !state) return <div className="aspect-square w-full max-w-[16rem] animate-pulse rounded-2xl bg-black/[0.06]" aria-hidden />;

  const scale = baseScale(img) * state.zoom;
  const min = minZoom(img);
  const pct = (v: number) => `${(v / VIEW) * 100}%`;

  return (
    <div className="flex w-full max-w-[16rem] flex-col gap-3">
      <div
        ref={box}
        role="img"
        aria-label={L.cropArea}
        tabIndex={0}
        className="relative aspect-square w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl ring-1 ring-black/10 outline-none focus-visible:ring-2 focus-visible:ring-black/40 active:cursor-grabbing"
        style={{ background: backdrop }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: state.x, oy: state.y };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const r = ratio();
          update((s) => ({ ...s, x: d.ox + (e.clientX - d.sx) / r, y: d.oy + (e.clientY - d.sy) / r }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 20 : 6;
          const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
          if (moves[e.key]) {
            e.preventDefault();
            update((s) => ({ ...s, x: s.x + moves[e.key][0], y: s.y + moves[e.key][1] }));
          } else if (e.key === "+" || e.key === "=") {
            e.preventDefault();
            update((s) => ({ ...s, zoom: s.zoom * 1.1 }));
          } else if (e.key === "-") {
            e.preventDefault();
            update((s) => ({ ...s, zoom: s.zoom / 1.1 }));
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- معاينةٌ محلّيةٌ لملفٍّ لم يُرفع بعد */}
        <img
          src={src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{
            width: pct(img.w * scale),
            height: pct(img.h * scale),
            left: pct(VIEW / 2 + state.x - (img.w * scale) / 2),
            top: pct(VIEW / 2 + state.y - (img.h * scale) / 2),
          }}
        />
        {/* دائرةُ الإرشاد: حيث يظهر الوجهُ في الصور الدائرية الصغيرة — وما خارجها يُرى في البطاقة والملف */}
        <span aria-hidden className="pointer-events-none absolute inset-[6%] rounded-full ring-2 ring-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.18)]" />
      </div>

      <label className="flex items-center gap-2 text-xs text-black/60">
        <span className="shrink-0 font-semibold">{L.zoom}</span>
        <input
          id="avatar-zoom"
          type="range"
          min={Math.round(min * 100)}
          max={MAX_ZOOM * 100}
          step={1}
          value={Math.round(state.zoom * 100)}
          onChange={(e) => update((s) => ({ ...s, zoom: Number(e.target.value) / 100 }))}
          className="w-full accent-[var(--brand-temptress)]"
          aria-valuetext={`${Math.round(state.zoom * 100)}%`}
        />
      </label>
      <div className="flex flex-wrap gap-2 text-xs">
        <button type="button" className="rounded-lg border border-black/10 px-2.5 py-1.5 font-semibold text-black/70 hover:bg-black/[0.03]" onClick={() => update(() => ({ zoom: min, x: 0, y: 0 }))}>
          {L.fitWhole}
        </button>
        <button type="button" className="rounded-lg border border-black/10 px-2.5 py-1.5 font-semibold text-black/70 hover:bg-black/[0.03]" onClick={() => update(() => ({ zoom: 1, x: 0, y: 0 }))}>
          {L.fillFrame}
        </button>
        <button type="button" className="rounded-lg border border-black/10 px-2.5 py-1.5 font-semibold text-black/70 hover:bg-black/[0.03]" onClick={() => setState(initial(img))}>
          {L.resetCrop}
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-black/45">{L.cropHint}</p>
    </div>
  );
}
