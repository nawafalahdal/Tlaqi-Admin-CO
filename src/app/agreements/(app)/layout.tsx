import { AppSidebar } from "@/components/sidebar/AppSidebar";

/** إطارُ الصفحة الموحَّد — الهوامشُ والعرضُ الأقصى كبقية صفحات المنصة (كان المحتوى يلتصق بحافة الشاشة) */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <AppSidebar>
      <main className="page-shell">{children}</main>
    </AppSidebar>
  );
}
