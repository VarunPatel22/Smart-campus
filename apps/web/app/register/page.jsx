"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthShell from "../components/AuthShell";
import { Button, Input } from "../components/ui";
import { apiPost } from "../lib/api";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("STUDENT"); // ADMIN | FACULTY | STUDENT

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      // Backend requires: name, email, password, role
      await apiPost("/auth/register", { name, email, password, role });
      router.push("/login");
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create account"
      subtitle="Register once. Then login to access your dashboard."
      footer={
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Already have an account?</span>
          <Link href="/login" className="font-semibold text-slate-900 hover:underline">
            Login
          </Link>
        </div>
      }
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Full name</div>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Varun Patel" />
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Email</div>
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            type="email"
            autoComplete="email"
          />
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Password</div>
          <Input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a strong password"
            type="password"
            autoComplete="new-password"
          />
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-slate-600">Role</div>
          <select
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-200"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="STUDENT">Student</option>
            <option value="FACULTY">Faculty</option>
            <option value="ADMIN">Admin</option>
          </select>
          <div className="mt-1 text-xs text-slate-500">
            Tip: For real deployments, keep Admin creation restricted.
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <Button
          className="w-full"
          disabled={busy || !name.trim() || !email.trim() || !password.trim() || !role}
          type="submit"
        >
          {busy ? "Creating…" : "Create account"}
        </Button>

        <div className="text-center text-xs text-slate-500">
          After registering, login and you’ll be routed based on your role.
        </div>
      </form>
    </AuthShell>
  );
}