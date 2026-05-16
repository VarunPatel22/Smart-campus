"use client";

import { useEffect, useState } from "react";
import { apiGet } from "../../lib/api";
import { useMe } from "../../lib/useMe";

export default function StudentAttendancePage() {
  const me = useMe();
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (me && me.role === "STUDENT") {
      apiGet("/student/attendance/summary")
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
      <h1>Attendance Summary</h1>
      <p><a href="/student">← Back</a></p>

      {msg ? <p style={{ color: "crimson" }}>{msg}</p> : null}

      {items.length === 0 ? (
        <p>No attendance data yet. (Faculty has to take attendance at least once.)</p>
      ) : (
        <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12, width: "100%" }}>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Total Classes</th>
              <th>Present</th>
              <th>%</th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.subjectCode}>
                <td>{x.subjectCode} - {x.subjectName}</td>
                <td>{x.total}</td>
                <td>{x.present}</td>
                <td>{x.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}