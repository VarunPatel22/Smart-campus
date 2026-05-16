"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../lib/api";
import { useMe } from "../../lib/useMe";

export default function AdminAssignmentsPage() {
  const me = useMe();

  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState("");

  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [facultyId, setFacultyId] = useState("");

  async function load() {
    const [secs, subs, users, assigns] = await Promise.all([
      apiGet("/admin/sections"),
      apiGet("/admin/subjects"),
      apiGet("/admin/users"),
      apiGet("/admin/assignments")
    ]);

    const facs = users.filter((u) => u.role === "FACULTY");

    setSections(secs);
    setSubjects(subs);
    setFaculty(facs);
    setItems(assigns);

    if (!sectionId && secs.length) setSectionId(secs[0].id);
    if (!subjectId && subs.length) setSubjectId(subs[0].id);
    if (!facultyId && facs.length) setFacultyId(facs[0].id);
  }

  useEffect(() => {
    if (me && me.role === "ADMIN") load().catch((e) => setMsg(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  async function onCreate(e) {
    e.preventDefault();
    setMsg("");
    try {
      if (!sectionId || !subjectId || !facultyId) return setMsg("Select section, subject, faculty");
      await apiPost("/admin/assignments", { sectionId, subjectId, facultyId });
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

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Faculty Assignments</h1>
      <p><a href="/admin">← Back</a></p>

      <h3 style={{ marginTop: 16 }}>Assign faculty to section + subject</h3>

      {sections.length === 0 ? (
        <p style={{ color: "crimson" }}>Create sections first.</p>
      ) : subjects.length === 0 ? (
        <p style={{ color: "crimson" }}>Create subjects first.</p>
      ) : faculty.length === 0 ? (
        <p style={{ color: "crimson" }}>Create faculty users first.</p>
      ) : (
        <form onSubmit={onCreate} style={{ display: "grid", gap: 8, maxWidth: 720, marginTop: 12 }}>
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.department?.name} / {s.name}
              </option>
            ))}
          </select>

          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.department?.name} / {s.code} - {s.name}
              </option>
            ))}
          </select>

          <select value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
            {faculty.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>

          <button type="submit" style={{ width: 160 }}>Assign</button>
        </form>
      )}

      {msg ? <p style={{ marginTop: 12, color: "crimson" }}>{msg}</p> : null}

      <h3 style={{ marginTop: 20 }}>Current assignments</h3>
      <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12 }}>
        <thead>
          <tr>
            <th>Faculty</th>
            <th>Section</th>
            <th>Subject</th>
            <th>ID</th>
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td>{a.faculty?.name} ({a.faculty?.email})</td>
              <td>{a.section?.department?.name} / {a.section?.name}</td>
              <td>{a.subject?.code} - {a.subject?.name}</td>
              <td><code>{a.id}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}