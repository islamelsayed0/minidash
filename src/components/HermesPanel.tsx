"use client";

import { usePolling } from "@/lib/usePolling";
import type { HermesJob, HermesResp } from "@/lib/types";
import { timeAgo } from "@/lib/format";

function jobState(j: HermesJob): "ok" | "fail" | "idle" {
  if (j.failureStreak > 0 || (j.lastStatus && j.lastStatus !== "ok") || j.error) return "fail";
  if (!j.lastRunAt) return "idle";
  return "ok";
}

function until(iso: string | null): string {
  if (!iso) return "no next run";
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "due now";
  const m = Math.round(ms / 60_000);
  if (m < 60) return `in ${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `in ${h}h` : `in ${Math.round(h / 24)}d`;
}

export function HermesPanel() {
  const h = usePolling<HermesResp>("/api/hermes", 30_000);
  const jobs = h.data?.jobs ?? [];
  const failing = jobs.filter((j) => jobState(j) === "fail").length;
  const gatewayUp = !!h.data?.gatewayPid;

  return (
    <div className="card">
      <div className="panel-head">
        <div className="label">Hermes</div>
        <span className={`hermes-pill ${gatewayUp ? "up" : "down"}`}>
          {h.data ? (gatewayUp ? `gateway up · pid ${h.data.gatewayPid}` : "gateway DOWN") : "…"}
        </span>
        <span className="stamp">
          {jobs.length} jobs{failing ? ` · ${failing} failing` : ""}
        </span>
      </div>
      {h.error && <div className="error-note">{h.error}</div>}
      <div className="svc-list">
        {jobs.map((j) => {
          const st = jobState(j);
          return (
            <div className="svc-row" key={j.id} title={j.error ?? j.schedule}>
              <span className={`svc-dot ${st === "ok" ? "running" : st === "fail" ? "failed" : "unknown"}`} />
              <span className="name">{j.name}</span>
              <span className="pid">
                {j.lastRunAt ? `ran ${timeAgo(j.lastRunAt)}` : "never ran"} · {until(j.nextRunAt)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
