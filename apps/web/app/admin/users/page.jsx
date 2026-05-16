"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "../../lib/api";
import { useMe } from "../../lib/useMe";

export default function AdminUsersPage() {
  const me = useMe();

  const [items, setItems] = useState([]);
  const [msg, setMsg] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("STUDENT");
  const [password, setPassword] = useState("");

  async function load() {
    const data = await apiGet("/admin/users");
    setItems(data);
  }

  useEffect(() => {
    if (me && me.role === "ADMIN") load().catch((e) => setMsg(e.message));
  }, [me]);

  async function onCreate(e) {
    e.preventDefault();
    setMsg("");
    try {
      if (!name.trim() || !email.trim() || !password) {
        return setMsg("Name, email, password are required");
      }
      await apiPost("/admin/users", { name, email, role, password });
      setName("");
      setEmail("");
      setPassword("");
      setRole("STUDENT");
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
      <h1>Users</h1>
      <p><a href="/admin">← Back</a></p>

      <h3 style={{ marginTop: 16 }}>Create user</h3>
      <form onSubmit={onCreate} style={{ display: "grid", gap: 8, maxWidth: 520 }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />

        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="STUDENT">Student</option>
          <option value="FACULTY">Faculty</option>
          <option value="ADMIN">Admin</option>
        </select>

        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          type="password"
        />

        <button type="submit" style={{ width: 160 }}>Create</button>
      </form>

      {msg ? <p style={{ marginTop: 12, color: "crimson" }}>{msg}</p> : null}

      <h3 style={{ marginTop: 20 }}>All users</h3>
      <table border="1" cellPadding="8" style={{ borderCollapse: "collapse", marginTop: 12 }}>
        <thead>
          <tr>
            <th>Role</th>
            <th>Name</th>
            <th>Email</th>
            <th>ID</th>
          </tr>
        </thead>
        <tbody>
          {items.map((u) => (
            <tr key={u.id}>
              <td>{u.role}</td>
              <td>{u.name}</td>
              <td>{u.email}</td>
              <td><code>{u.id}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}