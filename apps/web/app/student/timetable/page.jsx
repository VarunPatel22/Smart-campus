"use client";

import { useEffect, useState } from "react";
import { apiGet } from "../../lib/api";
import { useMe } from "../../lib/useMe";

const DAYS = [
  { v: 1, label: "Mon" },
  { v: 2, label: "Tue" },
  { v: 3, label: "Wed" },
  { v: 4, label: "Thu" },
  { v: 5, label: "Fri" },
  { v: 6, label: "Sat" },
  { v: 0, label: "Sun" }
];

function dayLabel(d) {
  const x = DAYS.find((k) => k.v === d);
  return x ? x.label : String(d);
}

export default function StudentTimetablePage() {
  const me = useMe();
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (me && me.role === "STUDENT") {
      apiGet("/student/timetable")
        .then(setItems)
        .catch((e) => setMsg(e.message));
    }
  }, [me]);

  if (me === undefined) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!me) {
    window.location.href = "/login";
    return null;
  }
  if (me.role !== "STUDENT") return <p style={{ padding: 24 }}>Forbidden</p>;

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>My Timetable</h1>
      <p><a href="/student">← Back</a></p>

      {msg ? <p style={{ color: "crimson" }}>{msg}</p> : null}

      {items.length === 0 ? (
        <p>No timetable found. (Are you enrolled in a section?)</p>
      ) : (
        <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12, width: "100%" }}>
          <thead>
            <tr>
              <th>Day</th>
              <th>Time</th>
              <th>Subject</th>
              <th>Faculty</th>
              <th>Room</th>
              <th>Section</th>
            </tr>
          </thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id}>
                <td>{dayLabel(t.dayOfWeek)}</td>
                <td>{t.startTime} - {t.endTime}</td>
                <td>{t.subject?.code} - {t.subject?.name}</td>
                <td>{t.faculty?.name}</td>
                <td>{t.room?.label || `${t.room?.building ? t.room.building + " / " : ""}${t.room?.name}`}</td>
                <td>{t.section?.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}