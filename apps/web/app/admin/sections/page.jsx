"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../lib/api";
import { useMe } from "../../lib/useMe";

export default function AdminSectionsPage() {
  const me = useMe();
  const [departments, setDepartments] = useState([]);
  const [items, setItems] = useState([]);
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const [deps, secs] = await Promise.all([apiGet("/admin/departments"), apiGet("/admin/sections")]);
    setDepartments(deps);
    setItems(secs);
    if (!departmentId && deps.length) setDepartmentId(deps[0].id);
  }

  useEffect(() => {
    if (me && me.role === "ADMIN") load().catch((e) => setMsg(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  async function onCreate(e) {
    e.preventDefault();
    setMsg("");
    try {
      if (!departments.length) return setMsg("Create a Department first");
      if (!name.trim()) return setMsg("Section name required");
      await apiPost("/admin/sections", { departmentId, name });
      setName("");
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
      <h1>Sections</h1>
      <p><a href="/admin">← Back</a></p>

      {departments.length === 0 ? (
        <p style={{ marginTop: 12, color: "crimson" }}>Create at least one Department first.</p>
      ) : (
        <form onSubmit={onCreate} style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Section e.g., CS-2A" />
          <button type="submit">Add</button>
        </form>
      )}

      {msg ? <p style={{ marginTop: 12, color: "crimson" }}>{msg}</p> : null}

      <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12 }}>
        <thead>
          <tr>
            <th>Department</th>
            <th>Section</th>
            <th>ID</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id}>
              <td>{s.department?.name}</td>
              <td>{s.name}</td>
              <td><code>{s.id}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}