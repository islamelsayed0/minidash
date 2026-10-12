import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import type { HermesJob, HermesResp } from "@/lib/types";

const execFileAsync = promisify(execFile);
const JOBS_PATH = join(homedir(), ".hermes", "cron", "jobs.json");

type RawJob = {
  id?: string;
  name?: string;
  enabled?: boolean;
  schedule_display?: string;
  schedule?: string;
  last_status?: string | null;
  last_run_at?: string | null;
  next_run_at?: string | null;
  last_error?: string | null;
  last_delivery_error?: string | null;
  failure_streak?: number;
  repeat?: string | number | null;
};

// Read only view of the Hermes agent: gateway process plus scheduled jobs.
// Prompts and delivery targets are intentionally never returned.
export async function GET() {
  let gatewayPid: number | null = null;
  try {
    const { stdout } = await execFileAsync("launchctl", ["list"]);
    for (const line of stdout.split("\n")) {
      const [pidRaw, , label] = line.split("\t");
      if (label?.trim() === "ai.hermes.gateway") gatewayPid = pidRaw === "-" ? null : Number(pidRaw);
    }
  } catch {
    // leave gatewayPid null
  }

  try {
    const raw = JSON.parse(await readFile(JOBS_PATH, "utf8"));
    const list: RawJob[] = Array.isArray(raw?.jobs) ? raw.jobs : Object.values(raw?.jobs ?? {});
    const jobs: HermesJob[] = list
      .filter((j) => j.enabled !== false)
      .map((j) => {
        const err = j.last_error || j.last_delivery_error || null;
        return {
          id: j.id ?? "",
          name: j.name ?? j.id ?? "job",
          schedule: j.schedule_display ?? j.schedule ?? "",
          lastStatus: j.last_status ?? null,
          lastRunAt: j.last_run_at ?? null,
          nextRunAt: j.next_run_at ?? null,
          failureStreak: j.failure_streak ?? 0,
          error: err ? String(err).slice(0, 160) : null,
        };
      })
      .sort((a, b) => (a.nextRunAt ?? "9").localeCompare(b.nextRunAt ?? "9"));

    const body: HermesResp = { gatewayPid, jobs };
    return Response.json(body);
  } catch {
    return Response.json({ gatewayPid, jobs: [], error: "jobs file unreadable" }, { status: 502 });
  }
}
