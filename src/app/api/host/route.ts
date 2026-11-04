import os from "node:os";
import { execFileSync } from "node:child_process";

export const dynamic = "force-dynamic";

function sh(cmd: string, args: string[]): string {
  try { return execFileSync(cmd, args, { encoding: "utf8", timeout: 3000 }).trim(); } catch { return ""; }
}

export async function GET() {
  const chip = sh("sysctl", ["-n", "machdep.cpu.brand_string"]) || os.cpus()[0]?.model || "";
  const memGB = Math.round(os.totalmem() / 1073741824);
  const macos = sh("sw_vers", ["-productVersion"]);
  const uptimeH = Math.floor(os.uptime() / 3600);
  return Response.json({ chip, memGB, cores: os.cpus().length, macos, uptimeH });
}
