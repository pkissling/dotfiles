import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  const local = homedir() + "/.agents/AGENTS.local.md";
  pi.on("before_agent_start", event => {
    let systemPrompt = event.systemPrompt.replaceAll("/ponytail:ponytail-review", "/ponytail-review");
    if (existsSync(local)) {
      systemPrompt = systemPrompt.replace("@~/.agents/AGENTS.local.md", () => readFileSync(local, "utf8"));
    }
    return { systemPrompt };
  });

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
