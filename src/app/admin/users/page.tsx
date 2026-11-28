"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Users as UsersIcon } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiGet, apiPatch, getErrorMessage } from "@/lib/api-client";
import type { User, UserRole } from "@/types/api";
import { ErrorBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { SkeletonRow } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableContainer,
  TableHead,
  TableRow,
  Th,
  Td,
} from "@/components/ui/Table";

export default function AdminUsersPage() {
  const { role, isLoading: authLoading } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    apiGet<User[]>("/users")
      .then(setUsers)
      .catch((err) => setError(getErrorMessage(err)));
  };

  useEffect(() => {
    if (role === "ADMIN") load();
  }, [role]);

  const handleRoleChange = async (user: User, newRole: UserRole) => {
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

  if (authLoading) return <Spinner label="Loading..." />;
  if (role !== "ADMIN") {
    return <ErrorBanner message="Forbidden: this area is only available to administrators." />;
  }

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary">
          <UsersIcon className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-foreground">User management</h1>
          <p className="text-sm text-muted-foreground">
            Change roles and activate or deactivate accounts.
          </p>
        </div>
      </div>
      <ErrorBanner message={error} />
      {!users && !error && (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <Th>Username</Th>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>Active</Th>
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
      {users && (
        <TableContainer>
          <Table>
            <TableHead>
              <tr>
                <Th>Username</Th>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>Active</Th>
                <Th></Th>
              </tr>
            </TableHead>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <Td className="font-medium">{u.username}</Td>
                  <Td className="text-muted-foreground">{u.email || "-"}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Badge variant={u.role === "ADMIN" ? "primary" : "neutral"}>
                        {u.role === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                        {u.role}
                      </Badge>
                      <Select
                        value={u.role}
                        disabled={busyId === String(u.id)}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="h-8 w-28 text-xs"
                      >
                        <option value="USER">USER</option>
                        <option value="ADMIN">ADMIN</option>
                      </Select>
                    </div>
                  </Td>
                  <Td>
                    <button
                      disabled={busyId === String(u.id)}
                      onClick={() => handleActiveToggle(u)}
                      className="disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Badge variant={u.isActive ? "success" : "danger"}>
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </button>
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
