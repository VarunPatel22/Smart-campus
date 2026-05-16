"use client";

import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost } from "../../lib/api";
import { useMe } from "../../lib/useMe";

const DAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" }
];

function dayLabel(d) {
  const x = DAYS.find((k) => k.value === d);
  return x ? x.label : String(d);
}

export default function AdminTimetablePage() {
  const me = useMe();

  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState("");

  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");

  async function load() {
    const [secs, subs, rms, users, tt] = await Promise.all([
      apiGet("/admin/sections"),
      apiGet("/admin/subjects"),
      apiGet("/admin/rooms"),
      apiGet("/admin/users"),
      apiGet("/admin/timetable")
    ]);

    const facs = users.filter((u) => u.role === "FACULTY");

    setSections(secs);
    setSubjects(subs);
    setRooms(rms);
    setFaculty(facs);
    setItems(tt);

    if (!sectionId && secs.length) setSectionId(secs[0].id);
    if (!subjectId && subs.length) setSubjectId(subs[0].id);
    if (!facultyId && facs.length) setFacultyId(facs[0].id);
    if (!roomId && rms.length) setRoomId(rms[0].id);
  }

  useEffect(() => {
    if (me && me.role === "ADMIN") load().catch((e) => setMsg(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const roomLabel = useMemo(() => {
    const m = new Map();
    for (const r of rooms) {
      m.set(r.id, r.label || `${r.building ? r.building + " / " : ""}${r.name}`);
    }
    return m;
  }, [rooms]);

  async function onCreate(e) {
    e.preventDefault();
    setMsg("");

    try {
      if (!sectionId || !subjectId || !facultyId || !roomId) return setMsg("Select section, subject, faculty, room");
      if (!startTime || !endTime) return setMsg("Start and end time required");

      await apiPost("/admin/timetable", {
        sectionId,
        subjectId,
        facultyId,
        roomId,
        dayOfWeek: Number(dayOfWeek),
        startTime,
        endTime
      });

      await load();
    } catch (err) {
      setMsg(err.message);
    }
  }

  if (me === undefined) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!me) {
    window.location.href = "/login";
    return null;
  }
  if (me.role !== "ADMIN") return <p style={{ padding: 24 }}>Forbidden</p>;

  const missing =
    sections.length === 0 ? "sections" :
    subjects.length === 0 ? "subjects" :
    rooms.length === 0 ? "rooms" :
    faculty.length === 0 ? "faculty users" :
    null;

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Timetable</h1>
      <p><a href="/admin">← Back</a></p>

      {missing ? (
        <p style={{ color: "crimson" }}>
          Missing {missing}. Please create them first.
        </p>
      ) : (
        <form onSubmit={onCreate} style={{ display: "grid", gap: 8, maxWidth: 760, marginTop: 12 }}>
          <label>
            Section
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} style={{ display: "block", width: "100%" }}>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.department?.name} / {s.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Subject
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} style={{ display: "block", width: "100%" }}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.department?.name} / {s.code} - {s.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Faculty
            <select value={facultyId} onChange={(e) => setFacultyId(e.target.value)} style={{ display: "block", width: "100%" }}>
              {faculty.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </label>

          <label>
            Room
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} style={{ display: "block", width: "100%" }}>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {roomLabel.get(r.id)}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            <label>
              Day
              <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} style={{ display: "block" }}>
                {DAYS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </label>

            <label>
              Start
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} style={{ display: "block" }} />
            </label>

            <label>
              End
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} style={{ display: "block" }} />
            </label>

            <button type="submit" style={{ height: 32 }}>Add slot</button>
          </div>
        </form>
      )}

      {msg ? <p style={{ marginTop: 12, color: "crimson" }}>{msg}</p> : null}

      <h3 style={{ marginTop: 20 }}>All timetable entries</h3>
      <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12, width: "100%" }}>
        <thead>
          <tr>
            <th>Day</th>
            <th>Time</th>
            <th>Section</th>
            <th>Subject</th>
            <th>Faculty</th>
            <th>Room</th>
            <th>ID</th>
          </tr>
        </thead>
        <tbody>
          {items.map((t) => (
            <tr key={t.id}>
              <td>{dayLabel(t.dayOfWeek)}</td>
              <td>{t.startTime} - {t.endTime}</td>
              <td>{t.section?.name}</td>
              <td>{t.subject?.code} - {t.subject?.name}</td>
              <td>{t.faculty?.name}</td>
              <td>{t.room?.label || `${t.room?.building ? t.room.building + " / " : ""}${t.room?.name}`}</td>
              <td><code>{t.id}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}