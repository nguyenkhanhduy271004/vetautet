"use client";

import Link from "next/link";
import { ArrowRight, Bell, BookOpenText, GitBranch, Languages, LayoutDashboard, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Spinner } from "@/components/Spinner";
import { ErrorBanner } from "@/components/ErrorBanner";
import { AdminHeader } from "@/components/AdminHeader";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";

const sections: { href: string; title: MessageKey; description: MessageKey; icon: typeof Users }[] = [
  {
    href: "/admin/users",
    title: "admin.home.sections.users.title",
    description: "admin.home.sections.users.description",
    icon: Users,
  },
  {
    href: "/admin/saga",
    title: "admin.home.sections.saga.title",
    description: "admin.home.sections.saga.description",
    icon: GitBranch,
  },
  {
    href: "/admin/notifications",
    title: "admin.home.sections.notifications.title",
    description: "admin.home.sections.notifications.description",
    icon: Bell,
  },
  {
    href: "/admin/i18n",
    title: "admin.home.sections.i18n.title",
    description: "admin.home.sections.i18n.description",
    icon: Languages,
  },
  {
    href: "/admin/knowledge",
    title: "admin.home.sections.knowledge.title",
    description: "admin.home.sections.knowledge.description",
    icon: BookOpenText,
  },
];

export default function AdminHomePage() {
  const { role, isLoading } = useAuth();
  const { t } = useI18n();

  if (isLoading) return <Spinner label={t("common.loadingAdmin")} />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("common.adminOnly")} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title={t("admin.home.title")}
        description={t("admin.home.description")}
        icon={LayoutDashboard}
      />

      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link
              key={section.href}
              href={section.href}
              className="group flex items-center gap-4 px-6 py-5 transition-colors hover:bg-surface-muted"
            >
              <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={1.5} />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-medium text-foreground">{t(section.title)}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t(section.description)}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" strokeWidth={1.5} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
