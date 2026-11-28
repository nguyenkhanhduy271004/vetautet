"use client";

import Link from "next/link";
import { ArrowRight, GitBranch, LayoutDashboard, Ticket, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Spinner } from "@/components/Spinner";
import { ErrorBanner } from "@/components/ErrorBanner";
import { AdminHeader } from "@/components/AdminHeader";
import { Card, CardContent } from "@/components/ui/Card";

const sections = [
  {
    href: "/admin/users",
    title: "Quản lý người dùng",
    description: "Xem danh sách tài khoản, phân quyền USER / ADMIN và kích hoạt hoặc khóa tài khoản.",
    cta: "Mở quản lý người dùng",
    icon: Users,
  },
  {
    href: "/admin/saga",
    title: "Công cụ Saga & Tồn kho",
    description:
      "Tra cứu trạng thái saga theo mã đơn hàng, kiểm tra tồn kho Redis theo mã vé và đồng bộ Kafka partitions.",
    cta: "Mở công cụ Saga",
    icon: GitBranch,
  },
  {
    href: "/tickets",
    title: "Danh sách vé mở bán",
    description: "Xem trang vé lẻ công khai và kiểm tra số lượng tồn kho hiển thị cho khách hàng.",
    cta: "Xem trang vé",
    icon: Ticket,
  },
];

export default function AdminHomePage() {
  const { role, isLoading } = useAuth();

  if (isLoading) return <Spinner label="Đang tải quyền quản trị..." />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message="Forbidden: this area is only available to administrators." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title="Bảng điều khiển quản trị"
        description="Quản lý tài khoản người dùng, hạ tầng xử lý đơn Saga / Redis / Kafka và vé mở bán."
        icon={LayoutDashboard}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link key={section.href} href={section.href} className="group">
              <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-card-hover)]">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-light text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <h2 className="mb-1.5 text-base font-bold text-foreground group-hover:text-primary">
                      {section.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {section.description}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                    {section.cta}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
