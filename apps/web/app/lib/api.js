// apps/web/app/lib/api.js
const API =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined"
    ? window.location.origin.replace(":3000", ":4000")
    : "http://localhost:4000");

export async function apiGet(path) {
  const res = await fetch(`${API}${path}`, { credentials: "include" });
  const json = await res.json();
  if (json?.error) throw new Error(json.error);
  return json.data;
}

export async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body || {})
  });
  const json = await res.json();
  if (json?.error) throw new Error(json.error);
  return json.data ?? json;
}