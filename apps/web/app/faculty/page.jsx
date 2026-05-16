"use client";

import { useMe } from "../lib/useMe";

export default function FacultyHome() {
  const me = useMe();

  if (me === undefined) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!me) {
    window.location.href = "/login";
    return null;
  }
  if (me.role !== "FACULTY") return <p style={{ padding: 24 }}>Forbidden</p>;

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Faculty Dashboard</h1>
      <ul>
        <li><a href="/faculty/timetable">My Timetable</a></li>
      </ul>
    </main>
  );
}