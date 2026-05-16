"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import { apiGet } from "../lib/api";
import { Card } from "../components/ui";

export default function AdminHome() {
  const [loading, setLoading] = useState(true);
  const [deps, setDeps] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [secs, setSecs] = useState([]);
  const [subs, setSubs] = useState([]);
  const [users, setUsers] = useState([]);
  const [tt, setTt] = useState([]);

  useEffect(() => {
    let ok = true;
    (async () => {
      try {
        const [d, r, s, su, u, t] = await Promise.all([
          apiGet("/admin/departments"),
          apiGet("/admin/rooms"),
          apiGet("/admin/sections"),
          apiGet("/admin/subjects"),
          apiGet("/admin/users"),
          apiGet("/admin/timetable")
        ]);
        if (!ok) return;
        setDeps(d || []);
        setRooms(r || []);
        setSecs(s || []);
        setSubs(su || []);
        setUsers(u || []);
        setTt(t || []);
      } finally {
        if (ok) setLoading(false);
      }
    })();
    return () => {
      ok = false;
    };
  }, []);

  const stats = useMemo(
    () => [
      { label: "Departments", value: deps.length },
      { label: "Rooms", value: rooms.length },
      { label: "Sections", value: secs.length },
      { label: "Subjects", value: subs.length },
      { label: "Users", value: users.length },
      { label: "Timetable Entries", value: tt.length }
    ],
    [deps, rooms, secs, subs, users, tt]
  );

  return (
    <AppShell title="Admin Overview">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {stats.map((s) => (
          <Card
            key={s.label}
            title={s.label}
            description={loading ? "Loading…" : "Current total"}
            right={<div className="text-2xl font-bold text-slate-900">{loading ? "—" : s.value}</div>}
          >
            <div className="text-xs text-slate-500">Manage from the sidebar.</div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}