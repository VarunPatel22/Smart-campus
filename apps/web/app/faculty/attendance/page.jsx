"use client";

import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost } from "../../lib/api";
import { useMe } from "../../lib/useMe";

function todayYYYYMMDD() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function FacultyAttendancePage() {
  const me = useMe();

  const [msg, setMsg] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [date, setDate] = useState(todayYYYYMMDD());

  const [students, setStudents] = useState([]);
  const [sessionId, setSessionId] = useState("");

  // map studentId -> status
  const [statusByStudent, setStatusByStudent] = useState({});

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const sec = sp.get("sectionId") || "";
    const sub = sp.get("subjectId") || "";
    setSectionId(sec);
    setSubjectId(sub);
  }, []);

  async function loadRoster(secId) {
    const data = await apiGet(`/sections/roster?sectionId=${encodeURIComponent(secId)}`);
    setStudents(data);
    // default all PRESENT
    const defaults = {};
    for (const s of data) defaults[s.id] = "PRESENT";
    setStatusByStudent(defaults);
  }

  useEffect(() => {
    if (me && me.role === "FACULTY" && sectionId) {
      loadRoster(sectionId).catch((e) => setMsg(e.message));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, sectionId]);

  const canProceed = useMemo(() => {
    return sectionId && subjectId && date;
  }, [sectionId, subjectId, date]);

  async function startSession() {
    setMsg("");
    try {
      if (!canProceed) return setMsg("Missing sectionId/subjectId/date");
      const session = await apiPost("/attendance/session", { sectionId, subjectId, date });
      setSessionId(session.id);
      setMsg("Attendance session ready. Mark students and click Save.");
    } catch (err) {
      setMsg(err.message);
    }
  }

  function setStatus(studentId, status) {
    setStatusByStudent((prev) => ({ ...prev, [studentId]: status }));
  }

  async function save() {
    setMsg("");
    try {
      if (!sessionId) return setMsg("Click 'Start attendance' first");

      const records = students.map((s) => ({
        studentId: s.id,
        status: statusByStudent[s.id] || "ABSENT"
      }));

      await apiPost("/attendance/mark", { sessionId, records });
      setMsg("Saved!");
    } catch (err) {
      setMsg(err.message);
    }
  }

  if (me === undefined) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!me) {
    window.location.href = "/login";
    return null;
  }
  if (me.role !== "FACULTY") return <p style={{ padding: 24 }}>Forbidden</p>;

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Take Attendance</h1>
      <p><a href="/faculty/timetable">← Back to timetable</a></p>

      <div style={{ display: "grid", gap: 8, maxWidth: 520, marginTop: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: "#555" }}>Section ID</div>
          <code>{sectionId || "(missing)"}</code>
        </div>
        <div>
          <div style={{ fontSize: 12, color: "#555" }}>Subject ID</div>
          <code>{subjectId || "(missing)"}</code>
        </div>

        <label>
          Date
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{ display: "block" }}
          />
        </label>

        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={startSession} disabled={!canProceed}>
            Start attendance
          </button>
          <button onClick={save} disabled={!sessionId || students.length === 0}>
            Save
          </button>
        </div>
      </div>

      {msg ? <p style={{ marginTop: 12, color: "crimson" }}>{msg}</p> : null}

      <h3 style={{ marginTop: 20 }}>Roster</h3>

      {students.length === 0 ? (
        <p>No students enrolled in this section yet.</p>
      ) : (
        <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12, width: "100%" }}>
          <thead>
            <tr>
              <th>Student</th>
              <th>Email</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{s.email}</td>
                <td>
                  <label style={{ marginRight: 12 }}>
                    <input
                      type="radio"
                      name={`st-${s.id}`}
                      checked={(statusByStudent[s.id] || "PRESENT") === "PRESENT"}
                      onChange={() => setStatus(s.id, "PRESENT")}
                    />
                    Present
                  </label>

                  <label>
                    <input
                      type="radio"
                      name={`st-${s.id}`}
                      checked={(statusByStudent[s.id] || "PRESENT") === "ABSENT"}
                      onChange={() => setStatus(s.id, "ABSENT")}
                    />
                    Absent
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}