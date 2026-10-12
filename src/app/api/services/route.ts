import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ServiceState } from "@/lib/types";

const execFileAsync = promisify(execFile);

// Launchd label prefix for the locally managed jobs. It is read from the environment
// rather than written here because the real prefix names its owner, and a name committed
// once stays in history after it is edited out. Set SERVICE_PREFIX in a local env file.
const PREFIX = process.env.SERVICE_PREFIX ?? "com.example";

// KeepAlive services: expected to hold a PID at all times. A null PID means
// the service is actually down.
const PERSISTENT = [
  "ai.hermes.gateway",
  `${PREFIX}.collector-api`,
  "homebrew.mxcl.netdata",
  `${PREFIX}.uptime-kuma`,
  `${PREFIX}.homepage`,
  `${PREFIX}.ttyd`,
  `${PREFIX}.brain`,
  `${PREFIX}.desk`,
  `${PREFIX}.agentrooms`,
];

// Interval or calendar launchd jobs: a null PID between runs is normal.
// A nonzero last exit code means the most recent run failed.
const SCHEDULED = [
  `${PREFIX}.collector`,
  `${PREFIX}.collector-retention`,
  `${PREFIX}.restic-backup`,
  `${PREFIX}.deadman`,
  `${PREFIX}.update-check`,
  `${PREFIX}.email-poller`,
  `${PREFIX}.email-sender`,
];

const WATCHED = [...PERSISTENT, ...SCHEDULED];

// Read only `launchctl list`. Columns: PID, last exit status, label.
export async function GET() {
  try {
    const { stdout } = await execFileAsync("launchctl", ["list"]);
    const seen = new Map<string, { pid: number | null; lastExit: number | null }>();
    for (const line of stdout.split("\n")) {
      const [pidRaw, exitRaw, label] = line.split("\t");
      const name = label?.trim();
      if (!name || !WATCHED.includes(name)) continue;
      const exit = Number(exitRaw);
      seen.set(name, {
        pid: pidRaw === "-" ? null : Number(pidRaw),
        lastExit: Number.isFinite(exit) ? exit : null,
      });
    }

    const services: ServiceState[] = WATCHED.map((label) => {
      const row = seen.get(label);
      if (!row) return { label, pid: null, lastExit: null, status: "unknown" };
      const { pid, lastExit } = row;
      if (pid) return { label, pid, lastExit, status: "running" };
      if (SCHEDULED.includes(label)) {
        return { label, pid, lastExit, status: lastExit && lastExit !== 0 ? "failed" : "scheduled" };
      }
      return { label, pid, lastExit, status: "stopped" };
    });

    return Response.json({ services });
  } catch {
    return Response.json({ error: "launchctl unavailable" }, { status: 502 });
  }
}
