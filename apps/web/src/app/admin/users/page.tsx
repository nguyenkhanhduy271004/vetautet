"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Users as UsersIcon } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPatch, getErrorMessage } from "@/lib/api-client";
import type { User, UserRole } from "@/types/api";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { AdminHeader } from "@/components/AdminHeader";
import { useI18n } from "@/i18n/i18n-provider";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SkeletonRow } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Td,
  Th,
} from "@/components/ui/Table";

const ROLES: UserRole[] = ["USER", "STAFF", "ADMIN"];
const CONFIRM_ROLE = {
  USER: "admin.users.confirmDemote",
  STAFF: "admin.users.confirmStaff",
  ADMIN: "admin.users.confirmAdmin",
} as const;

export default function AdminUsersPage() {
  const { role, isLoading: authLoading } = useAuth();
  const { t } = useI18n();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | UserRole>("");

  const load = () => {
    apiGet<User[]>("/users")
      .then(setUsers)
      .catch((err) => setError(getErrorMessage(err)));
  };

  useEffect(() => {
    if (role === "ADMIN") load();
  }, [role]);

  const filteredUsers = useMemo(() => {
    if (!users) return null;
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (q && !`${u.username} ${u.email ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, query, roleFilter]);

  const handleRoleChange = async (user: User, newRole: UserRole) => {
    if (!window.confirm(t(CONFIRM_ROLE[newRole], { name: user.username }))) return;
    setBusyId(String(user.id));
    setRowError((prev) => ({ ...prev, [user.id]: "" }));
    try {
      const updated = await apiPatch<User>(`/users/${user.id}/role`, { role: newRole });
      setUsers((prev) => prev?.map((u) => (u.id === user.id ? updated : u)) ?? prev);
    } catch (err) {
      setRowError((prev) => ({ ...prev, [user.id]: getErrorMessage(err) }));
    } finally {
      setBusyId(null);
    }
  };

  const handleActiveToggle = async (user: User) => {
    if (user.isActive && !window.confirm(t("admin.users.confirmLock", { name: user.username }))) return;
    setBusyId(String(user.id));
    setRowError((prev) => ({ ...prev, [user.id]: "" }));
    try {
      const updated = await apiPatch<User>(`/users/${user.id}/active`, {
        isActive: !user.isActive,
      });
      setUsers((prev) => prev?.map((u) => (u.id === user.id ? updated : u)) ?? prev);
    } catch (err) {
      setRowError((prev) => ({ ...prev, [user.id]: getErrorMessage(err) }));
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) return <Spinner label={t("common.loadingAdmin")} />;
  if (role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <ErrorBanner message={t("common.adminOnly")} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[84rem] px-4 py-6 sm:px-6 sm:py-8">
      <AdminHeader
        title={t("admin.users.title")}
        description={t("admin.users.description")}
        icon={UsersIcon}
      />

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("admin.users.searchPlaceholder")}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-3">
          {users && (
            <span className="text-xs font-medium text-muted-foreground">
              {t("admin.users.totalPrefix")} <strong className="text-foreground">{users.length}</strong>{" "}
              {t("admin.users.totalSuffix")}
            </span>
          )}
          <div className="w-40">
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "" | UserRole)}
            >
              <option value="">{t("admin.users.allRoles")}</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`profile.roles.${r}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <ErrorBanner message={error} />

      {!filteredUsers && !error && (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <Th>{t("admin.users.columns.username")}</Th>
                <Th>{t("admin.users.columns.email")}</Th>
                <Th>{t("admin.users.columns.role")}</Th>
                <Th>{t("admin.users.columns.active")}</Th>
                <Th></Th>
              </tr>
            </TableHead>
            <TableBody>
              {Array.from({ length: 5 }).map((_, i) => (
                <SkeletonRow key={i} cols={5} />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {filteredUsers && (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <Th>{t("admin.users.columns.username")}</Th>
                <Th>{t("admin.users.columns.email")}</Th>
                <Th>{t("admin.users.columns.role")}</Th>
                <Th>{t("admin.users.columns.active")}</Th>
                <Th></Th>
              </tr>
            </TableHead>
            <TableBody>
              {filteredUsers.map((u) => (
                <TableRow key={u.id}>
                  <Td className="font-semibold">{u.username}</Td>
                  <Td className="text-muted-foreground">{u.email || "-"}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Select
                        value={u.role}
                        disabled={busyId === String(u.id)}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        aria-label={`${t("admin.users.columns.role")}: ${u.username}`}
                        className="h-9 w-44"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {t(`profile.roles.${r}`)}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Badge variant={u.isActive ? "success" : "danger"}>
                        {u.isActive ? t("admin.users.active") : t("admin.users.inactive")}
                      </Badge>
                      <Button variant="outline" size="sm" disabled={busyId === String(u.id)} onClick={() => handleActiveToggle(u)}>
                        {t(u.isActive ? "admin.users.lock" : "admin.users.unlock")}
                      </Button>
                    </div>
                  </Td>
                  <Td className="text-xs text-danger">{rowError[u.id]}</Td>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
