"use client";

import Link from "next/link";
import { ArrowRight, GitBranch, LayoutDashboard, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Spinner } from "@/components/Spinner";
import { ErrorBanner } from "@/components/ErrorBanner";
import { AdminHeader } from "@/components/AdminHeader";

const sections = [
  {
    href: "/admin/users",
    title: "Quản lý người dùng",
    description: "Danh sách tài khoản, phân quyền và khóa hoặc mở tài khoản",
    icon: Users,
  },
  {
    href: "/admin/saga",
    title: "Saga và tồn kho",
    description:
      "Trạng thái saga theo mã đơn, tồn kho Redis theo mã vé, đồng bộ Kafka partitions",
    icon: GitBranch,
  },
];

export default function AdminHomePage() {
  const { role, isLoading } = useAuth();

  if (isLoading) return <Spinner label="Đang tải quyền quản trị…" />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message="Khu vực này chỉ dành cho quản trị viên" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title="Tổng quan"
        description="Người dùng và hạ tầng xử lý đơn"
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
                <h2 className="text-sm font-medium text-foreground">{section.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{section.description}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" strokeWidth={1.5} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
