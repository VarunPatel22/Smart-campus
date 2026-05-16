"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AppShell from "../../components/AppShell";
import { Button, Card, Input } from "../../components/ui";
import { motion } from "framer-motion";

const LS_KEY = "esp32_base_url";

function normalizeBaseUrl(url) {
  let u = (url || "").trim();
  if (!u) return "";
  // If user enters 192.168.x.x without protocol
  if (!u.startsWith("http://") && !u.startsWith("https://")) u = "http://" + u;
  // Remove trailing slash
  if (u.endsWith("/")) u = u.slice(0, -1);
  return u;
}

async function espGet(base, path) {
  const res = await fetch(base + path, { method: "GET" });
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json();
}

async function espPost(base, path, body) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status} ${text}`);
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export default function SwitchingPage() {
  const [baseUrl, setBaseUrl] = useState("");
  const [savedBaseUrl, setSavedBaseUrl] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const timerRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(LS_KEY) || "";
    const normalized = normalizeBaseUrl(saved);
    setBaseUrl(normalized);
    setSavedBaseUrl(normalized);
  }, []);

  const connected = useMemo(() => !!savedBaseUrl, [savedBaseUrl]);

  async function refresh() {
    if (!savedBaseUrl) {
      setError("Set ESP32 Base URL first (e.g., http://192.168.1.50).");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await espGet(savedBaseUrl, "/api/status");
      setStatus(data);
    } catch (e) {
      setError(e.message || "Failed to fetch ESP32 status");
    } finally {
      setLoading(false);
    }
  }

  async function saveUrl() {
    const normalized = normalizeBaseUrl(baseUrl);
    localStorage.setItem(LS_KEY, normalized);
    setSavedBaseUrl(normalized);
    setError("");
    // refresh immediately
    if (normalized) await refresh();
  }

  async function setMode(mode) {
    if (!savedBaseUrl) return;
    setBusy(true);
    setError("");
    try {
      await espPost(savedBaseUrl, "/api/mode", { mode });
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function setRelay(channel, on) {
    if (!savedBaseUrl) return;
    setBusy(true);
    setError("");
    try {
      await espPost(savedBaseUrl, "/api/relay", { channel, on });
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // auto-refresh every 3s when connected
  useEffect(() => {
    if (!connected) return;

    // initial load
    refresh().catch(() => {});

    timerRef.current = setInterval(() => {
      refresh().catch(() => {});
    }, 3000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  return (
    <AppShell title="Switching System">
      <div className="grid grid-cols-1 gap-4">
        <Card
          title="ESP32 Connection"
          description="Enter the ESP32 IP shown in Serial Monitor (same Wi‑Fi/hotspot)."
          right={
            <Button variant="secondary" onClick={saveUrl} disabled={!baseUrl.trim()}>
              Save URL
            </Button>
          }
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
            <Input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://192.168.1.50"
            />
            <Button onClick={refresh} disabled={!savedBaseUrl || loading} className="w-full">
              {loading ? "Refreshing…" : "Refresh"}
            </Button>
          </div>

          <div className="mt-2 text-xs text-slate-500">
            Saved: <span className="font-medium text-slate-900">{savedBaseUrl || "—"}</span>
          </div>

          {error ? (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}
        </Card>

        <Card
          title="Mode"
          description="MANUAL allows switching relays. AUTO blocks manual relay changes."
          right={
            <div className="text-sm">
              Current:{" "}
              <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-900">
                {status?.mode || "—"}
              </span>
            </div>
          }
        >
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMode("MANUAL")} disabled={!savedBaseUrl || busy}>
              Set MANUAL
            </Button>
            <Button variant="secondary" onClick={() => setMode("AUTO")} disabled={!savedBaseUrl || busy}>
              Set AUTO
            </Button>
          </div>

          <div className="mt-2 text-xs text-slate-500">
            ESP32 IP: <span className="font-medium text-slate-900">{status?.ip || "—"}</span>
          </div>
        </Card>

        <Card title="Relays" description="Use Relay 1 for your 9V light (COM → NO wiring).">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            {(status?.relays || [false, false, false, false]).map((isOn, idx) => {
              const channel = idx + 1;
              const mode = status?.mode || "—";
              const disabled = !savedBaseUrl || busy || mode !== "MANUAL";

              return (
                <motion.div
                  key={channel}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.15 }}
                  className="rounded-2xl border bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">Relay {channel}</div>
                    <span
                      className={[
                        "rounded-full px-2 py-1 text-xs font-bold",
                        isOn ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      ].join(" ")}
                    >
                      {isOn ? "ON" : "OFF"}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button onClick={() => setRelay(channel, true)} disabled={disabled}>
                      ON
                    </Button>
                    <Button variant="secondary" onClick={() => setRelay(channel, false)} disabled={disabled}>
                      OFF
                    </Button>
                  </div>

                  {mode !== "MANUAL" ? (
                    <div className="mt-2 text-xs text-slate-500">Switch to MANUAL to control.</div>
                  ) : (
                    <div className="mt-2 text-xs text-slate-500">Channel {channel}</div>
                  )}
                </motion.div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <div className="font-semibold text-slate-900">Wiring recap (Relay 1):</div>
            <div>9V + → COM</div>
            <div>NO → Light +</div>
            <div>Light − → 9V −</div>
          </div>
        </Card>

        <Card title="Raw Status JSON" description="Helpful for debugging.">
          <pre className="overflow-auto rounded-2xl border bg-slate-50 p-4 text-xs text-slate-700">
            {status ? JSON.stringify(status, null, 2) : "{ }"}
          </pre>
        </Card>
      </div>
    </AppShell>
  );
}