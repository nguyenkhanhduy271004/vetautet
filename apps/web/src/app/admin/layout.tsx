import { AdminShell } from "@/components/admin/AdminShell";
import { AdminNotificationsProvider } from "@/context/admin-notifications-context";
import { NotificationToaster } from "@/components/admin/NotificationToaster";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AdminNotificationsProvider>
      <AdminShell>{children}</AdminShell>
      <NotificationToaster />
    </AdminNotificationsProvider>
  );
}
