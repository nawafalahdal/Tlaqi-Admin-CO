import { AppSidebar } from "@/components/sidebar/AppSidebar";

/** «بطاقتي الرقمية» داخل إطار المنصة كبقية الصفحات — و`/card/print` يبقى بلا إطار للطباعة */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppSidebar>{children}</AppSidebar>;
}
