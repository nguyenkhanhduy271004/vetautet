import { AdminTopBar } from "@/components/AdminTopBar";
import { AdminNotificationsProvider } from "@/context/admin-notifications-context";
import { NotificationToaster } from "@/components/admin/NotificationToaster";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AdminNotificationsProvider>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <AdminTopBar />
        <main className="flex-1">{children}</main>
      </div>
      <NotificationToaster />
    </AdminNotificationsProvider>
  );
}
