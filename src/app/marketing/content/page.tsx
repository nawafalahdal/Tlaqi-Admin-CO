import { marketingPage } from "@/lib/marketing/page";
import { workQueue } from "@/lib/marketing/workQueue";
import { MkHeader } from "../_components/MkHeader";
import { WorkQueueView } from "../_components/WorkQueueView";
import { Muted } from "../_components/bits";

export const dynamic = "force-dynamic";

/** صفحةُ عملٍ لمرحلة «المحتوى» — منشوراتُ الحملات التي يعمل فيها صاحبُ الطلب، قيد العمل وحده (ما أُرشف
 *  لا يظهر)، بصفحاتٍ من عشرين. لا تقرأ ملفَّ Google Sheets، ولا تكتب شيئاً. */
export default async function WorkPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { actor, mk, isManager, canArchive, work, notices } = await marketingPage("/marketing/content");
  const { p } = await searchParams;
  const queue = work ? await workQueue(actor, "content", { page: Number.parseInt(p ?? "1", 10) || 1 }) : null;
  return (
    <main className="page-shell">
      <MkHeader mk={mk} current="content" isManager={isManager} canArchive={canArchive} work={work} notices={notices} title={mk.work.titles.content} description={mk.work.hints.content} />
      {queue ? <WorkQueueView mk={mk} stage="content" {...queue} /> : <Muted>{mk.work.noAccess}</Muted>}
    </main>
  );
}
