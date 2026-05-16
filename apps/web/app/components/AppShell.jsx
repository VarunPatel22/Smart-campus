"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ToggleLeft } from "lucide-react";
import {
  LayoutDashboard,
  Building2,
  DoorOpen,
  Layers,
  BookOpen,
  Users,
  CalendarDays,
  ClipboardCheck,
  LogOut
} from "lucide-react";
import { apiPost } from "../lib/api";
import { useMe } from "../lib/useMe";

function NavItem({ href, icon: Icon, label }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      className={[
        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
        active
          ? "bg-slate-900 text-white shadow"
          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
      ].join(" ")}
    >
      <Icon size={18} />
      <span className="font-medium">{label}</span>
    </Link>
  );
}

function SectionTitle({ children }) {
  return <div className="px-3 pt-5 pb-2 text-xs font-semibold text-slate-400">{children}</div>;
}

export default function AppShell({ children, title }) {
  const me = useMe();
  const router = useRouter();

  async function logout() {
    try {
      await apiPost("/auth/logout", {});
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const role = me?.role || "GUEST";

  const adminNav = (
    <>
      <NavItem href="/admin" icon={LayoutDashboard} label="Overview" />
      <SectionTitle>Manage</SectionTitle>
      <NavItem href="/admin/departments" icon={Building2} label="Departments" />
      <NavItem href="/admin/rooms" icon={DoorOpen} label="Rooms" />
      <NavItem href="/admin/sections" icon={Layers} label="Sections" />
      <NavItem href="/admin/subjects" icon={BookOpen} label="Subjects" />
      <NavItem href="/admin/users" icon={Users} label="Users" />
      <NavItem href="/admin/enrollments" icon={ClipboardCheck} label="Enrollments" />
      <NavItem href="/admin/assignments" icon={ClipboardCheck} label="Faculty Assignments" />
      <NavItem href="/admin/timetable" icon={CalendarDays} label="Timetable" />
      <NavItem href="/admin/switching" icon={ToggleLeft} label="Switching" />
    </>
  );

  const facultyNav = (
    <>
      <NavItem href="/faculty" icon={LayoutDashboard} label="Overview" />
      <NavItem href="/faculty/timetable" icon={CalendarDays} label="Timetable" />
      <NavItem href="/faculty/attendance" icon={ClipboardCheck} label="Attendance" />
    </>
  );

  const studentNav = (
    <>
      <NavItem href="/student" icon={LayoutDashboard} label="Overview" />
      <NavItem href="/student/timetable" icon={CalendarDays} label="Timetable" />
      <NavItem href="/student/attendance" icon={ClipboardCheck} label="Attendance" />
    </>
  );

  const nav =
    role === "ADMIN" ? adminNav : role === "FACULTY" ? facultyNav : role === "STUDENT" ? studentNav : null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-[280px_1fr]">
        {/* Sidebar */}
        <aside className="hidden md:block">
          <div className="sticky top-6 rounded-2xl border bg-white p-3 shadow-sm">
            <div className="px-3 py-3">
              <div className="text-lg font-bold text-slate-900">Pixelin</div>
              <div className="text-xs text-slate-500">Dashboard</div>
            </div>

            <div className="px-1">{nav}</div>

            <div className="mt-6 border-t pt-3">
              <button
                onClick={logout}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
              >
                <LogOut size={18} />
                Logout
              </button>
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="min-w-0">
          {/* Topbar */}
          <div className="mb-4 rounded-2xl border bg-white px-4 py-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">Signed in as</div>
                <div className="font-semibold text-slate-900">
                  {me?.name || "—"} <span className="text-slate-500">({me?.role || "—"})</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Page</div>
                <div className="font-semibold text-slate-900">{title || "Dashboard"}</div>
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={title || "page"}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18 }}
              className="rounded-2xl border bg-white p-4 shadow-sm md:p-6"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}