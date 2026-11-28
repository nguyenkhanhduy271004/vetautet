"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Save, ShieldCheck, UploadCloud, UserCircle2 } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiPatch, apiPostForm, getErrorMessage, resolveApiUrl } from "@/lib/api-client";
import type { User } from "@/types/api";
import { ErrorBanner, SuccessBanner } from "@/components/ErrorBanner";
import { Spinner } from "@/components/Spinner";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

export default function ProfilePage() {
  const { user, isLoading, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync local form field from loaded user
    if (user) setEmail(user.email ?? "");
  }, [user]);

  const handleEmailSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSuccess(null);
    setSavingEmail(true);
    try {
      const updated = await apiPatch<User>("/users/me", { email: email || undefined });
      setUser(updated);
      setEmailSuccess("Profile updated");
    } catch (err) {
      setEmailError(getErrorMessage(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    setAvatarError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("avatar", file);
      const updated = await apiPostForm<User>("/users/me/avatar", form);
      setUser(updated);
    } catch (err) {
      setAvatarError(getErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAvatar(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await uploadAvatar(file);
  };

  if (isLoading) return <Spinner label="Loading profile..." />;
  if (!user) return <ErrorBanner message="You need to be logged in to view your profile." />;

  const avatarUrl = resolveApiUrl(user.avatarPath);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 text-2xl font-bold text-foreground">Profile</h1>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Avatar</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorBanner message={avatarError} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            disabled={uploading}
            className={`mt-3 flex w-full items-center gap-4 rounded-xl border-2 border-dashed px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              dragOver
                ? "border-primary bg-primary-light"
                : "border-border-strong hover:border-primary hover:bg-surface-hover"
            }`}
          >
            <span className="relative shrink-0">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt="Avatar"
                  className="h-20 w-20 rounded-full object-cover ring-2 ring-border"
                />
              ) : (
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-light text-xl font-semibold text-primary ring-2 ring-border">
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                <Camera className="h-3.5 w-3.5" />
              </span>
            </span>
            <span>
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <UploadCloud className="h-4 w-4" />
                {uploading ? "Uploading..." : "Click or drag an image to upload"}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                PNG or JPG, used as your public avatar.
              </span>
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            disabled={uploading}
            className="hidden"
          />
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCircle2 className="h-4 w-4 text-primary" />
            Account details
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-y-3 text-sm text-foreground">
            <dt className="text-muted-foreground">Username</dt>
            <dd className="font-medium">{user.username}</dd>
            <dt className="text-muted-foreground">Role</dt>
            <dd>
              <Badge variant={user.role === "ADMIN" ? "primary" : "neutral"}>
                {user.role === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                {user.role}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">Active</dt>
            <dd>
              <Badge variant={user.isActive ? "success" : "danger"}>
                {user.isActive ? "Yes" : "No"}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">Joined</dt>
            <dd>{formatDate(user.createdAt)}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Edit email</CardTitle>
        </CardHeader>
        <form onSubmit={handleEmailSave}>
          <CardContent className="flex flex-col gap-3">
            <ErrorBanner message={emailError} />
            <SuccessBanner message={emailSuccess} />
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <Button type="submit" loading={savingEmail} className="w-fit">
              <Save className="h-4 w-4" />
              {savingEmail ? "Saving..." : "Save"}
            </Button>
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
