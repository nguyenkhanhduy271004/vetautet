import { AdminTopBar } from "@/components/AdminTopBar";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AdminTopBar />
      <main className="flex-1">{children}</main>
    </div>
  );
}
