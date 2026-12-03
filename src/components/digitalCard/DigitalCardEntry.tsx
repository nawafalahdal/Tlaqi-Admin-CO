import Link from "next/link";
import { Card } from "@/components/ui";

/** مدخلُ «بطاقتي الرقمية» من صفحة البيانات — للعضو والقائد معاً */
export function DigitalCardEntry({ title, hint }: { title: string; hint: string }) {
  return (
    <section data-digital-card-entry>
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
      <div className="min-w-0">
        <h2 className="text-base font-bold">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-black/55">{hint}</p>
      </div>
      <Link href="/card/digital" className="btn-brand inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold">
        {title}
      </Link>
    </Card>
    </section>
  );
}
