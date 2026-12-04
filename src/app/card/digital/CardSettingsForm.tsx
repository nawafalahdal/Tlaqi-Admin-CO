"use client";

import { useActionState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { guardAction } from "@/lib/actionGuard";
import { BIO_MAX } from "@/lib/digitalCardLimits";
import { saveDigitalCardAction as saveDigitalCardAction__server } from "./actions";

// فشلُ نقل الإجراء يُعاد خطأً في مكانه لا صفحةَ خطأ (`lib/actionGuard`)
const saveDigitalCardAction = guardAction(saveDigitalCardAction__server);

export type CardSettingsDefaults = {
  enabled: boolean;
  bioAr: string;
  bioEn: string;
  linkedin: string;
  whatsapp: string;
  showPhoto: boolean;
  showTitle: boolean;
  showDepartment: boolean;
  showEmail: boolean;
  showLinkedin: boolean;
  showPhone: boolean;
  allowMessages: boolean;
};

const inputCls =
  "min-h-11 rounded-xl border border-black/10 bg-white px-3.5 text-sm outline-none focus:border-[var(--brand-temptress)] focus:ring-2 focus:ring-[var(--brand-temptress)]/15";

function Toggle({ name, label, hint, def }: { name: keyof CardSettingsDefaults; label: string; hint?: string; def: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-xl px-1 py-1.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={def} className="mt-0.5 h-5 w-5 shrink-0 accent-[#341D2B]" />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-black/50">{hint}</span>}
      </span>
    </label>
  );
}

export function CardSettingsForm({ defaults }: { defaults: CardSettingsDefaults }) {
  const t = useTranslations().digitalCard;
  const [state, formAction, pending] = useActionState<{ error: string | null; saved?: boolean }, FormData>(saveDigitalCardAction, {
    error: null,
  });

  return (
    <form action={formAction} className="flex flex-col gap-5" data-card-settings>
      <div className="rounded-2xl bg-black/[0.03] p-3">
        <Toggle name="enabled" label={t.enable} hint={defaults.enabled ? t.enabledNote : t.disabledNote} def={defaults.enabled} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-bold">{t.aboutTitle}</legend>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-black/70">{t.bioAr}</span>
          <textarea name="bioAr" defaultValue={defaults.bioAr} maxLength={BIO_MAX} rows={3} dir="rtl" className={`${inputCls} py-2`} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-black/70">{t.bioEn}</span>
          <textarea name="bioEn" defaultValue={defaults.bioEn} maxLength={BIO_MAX} rows={3} dir="ltr" className={`${inputCls} py-2`} />
          <span className="text-xs text-black/45">{t.bioHint}</span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-black/70">{t.linkedin}</span>
          <input name="linkedin" defaultValue={defaults.linkedin} dir="ltr" inputMode="url" placeholder="https://www.linkedin.com/in/…" className={inputCls} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-black/70">{t.whatsapp}</span>
          <input name="whatsapp" defaultValue={defaults.whatsapp} dir="ltr" inputMode="tel" autoComplete="tel" placeholder="05XXXXXXXX" className={inputCls} />
          <span className="text-xs text-black/45">{t.whatsappHint}</span>
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 text-sm font-bold">{t.showTitle}</legend>
        <Toggle name="showPhoto" label={t.showPhoto} def={defaults.showPhoto} />
        <Toggle name="showTitle" label={t.showJob} def={defaults.showTitle} />
        <Toggle name="showDepartment" label={t.showDepartment} def={defaults.showDepartment} />
        <Toggle name="showEmail" label={t.showEmail} def={defaults.showEmail} />
        <Toggle name="showLinkedin" label={t.showLinkedin} def={defaults.showLinkedin} />
        <Toggle name="showPhone" label={t.showPhone} hint={t.showPhoneHint} def={defaults.showPhone} />
      </fieldset>

      <div className="rounded-2xl bg-emerald-50 p-3">
        <Toggle name="allowMessages" label={t.allowMessages} hint={t.allowHint} def={defaults.allowMessages} />
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {state.error}
        </p>
      )}
      {state.saved && !state.error && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {t.saved}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-brand min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60" data-card-save>
        {t.save}
      </button>
    </form>
  );
}
