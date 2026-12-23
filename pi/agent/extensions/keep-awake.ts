import { spawn, type ChildProcess } from "node:child_process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  let awake: ChildProcess | undefined;
  pi.on("agent_start", () => {
    if (process.platform !== "darwin" || awake) return;
    awake = spawn("/usr/bin/caffeinate", ["-i", "-s", "-w", String(process.pid)], { stdio: "ignore" });
    awake.on("error", () => { awake = undefined; });
  });
  function release() {
    awake?.kill();
    awake = undefined;
  }
  pi.on("agent_end", release);
  pi.on("session_shutdown", release);
}
