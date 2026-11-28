"use client";

import Link from "next/link";
import { ArrowRight, GitBranch, LayoutDashboard, Ticket, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Spinner } from "@/components/Spinner";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Card, CardContent } from "@/components/ui/Card";

const sections = [
  {
    href: "/admin/users",
    title: "User management",
    description: "View all users, change roles, and activate/deactivate accounts.",
    icon: Users,
  },
  {
    href: "/admin/saga",
    title: "Saga / stock tools",
    description:
      "Look up saga state for an order, check Redis stock for a ticket item, and ensure Kafka partitions.",
    icon: GitBranch,
  },
  {
    href: "/tickets",
    title: "Tickets",
    description: "Browse the public ticket listing.",
    icon: Ticket,
  },
];

export default function AdminHomePage() {
  const { role, isLoading } = useAuth();

  if (isLoading) return <Spinner label="Loading..." />;
  if (role !== "ADMIN") {
    return (
      <ErrorBanner message="Forbidden: this area is only available to administrators." />
    );
  }

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary">
          <LayoutDashboard className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Admin dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Manage users, orders infrastructure, and tickets.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link key={section.href} href={section.href} className="group">
              <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]">
                <CardContent className="flex h-full flex-col gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-light text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1">
                    <h2 className="mb-1 font-semibold text-foreground">{section.title}</h2>
                    <p className="text-sm text-muted-foreground">{section.description}</p>
                  </div>
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    Open
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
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
