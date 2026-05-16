"use client";

import { useMe } from "../lib/useMe";

export default function StudentHome() {
  const me = useMe();

  if (me === undefined) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!me) {
    window.location.href = "/login";
    return null;
  }
  if (me.role !== "STUDENT") return <p style={{ padding: 24 }}>Forbidden</p>;

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Student Dashboard</h1>
      <ul>
        <li><a href="/student/timetable">My Timetable</a></li>
        <li><a href="/student/attendance">Attendance Summary</a></li>
      </ul>
    </main>
  );
}