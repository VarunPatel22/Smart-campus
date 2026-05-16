"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthShell from "../components/AuthShell";
import { Button, Input } from "../components/ui";
import { apiGet, apiPost } from "../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      // Keep your existing logic if different:
      // Example: POST /auth/login { email, password }
      await apiPost("/auth/login", { email, password });

      // Then fetch /auth/me to know role and redirect
      const me = await apiGet("/auth/me");

      if (me?.role === "ADMIN") router.push("/admin");
      else if (me?.role === "FACULTY") router.push("/faculty");
      else router.push("/student");

      router.refresh();
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Login to continue to your dashboard."
      footer={
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">New here?</span>
          <Link href="/register" className="font-semibold text-slate-900 hover:underline">
            Create account
          </Link>
        </div>
      }
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Email</div>
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@pixelin.com"
            type="email"
            autoComplete="email"
          />
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Password</div>
          <Input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            type="password"
            autoComplete="current-password"
          />
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <Button className="w-full" disabled={busy || !email.trim() || !password.trim()} type="submit">
          {busy ? "Logging in…" : "Login"}
        </Button>

        <div className="text-center text-xs text-slate-500">
          Tip: Use your role account (Admin/Faculty/Student) to see the correct dashboard.
        </div>
      </form>
    </AuthShell>
  );
}