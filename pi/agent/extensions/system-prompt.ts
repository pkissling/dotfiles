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
}
