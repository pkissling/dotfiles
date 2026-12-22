import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { isEditToolResult, isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { green, red } from "./style.ts";

const exec = promisify(execFile);

export function linesSegment(pi: ExtensionAPI) {
  let added = 0, removed = 0;
  const writes = new Map<string, [number, number]>();

  pi.on("session_start", (_, ctx) => {
    if (!ctx.hasUI) return;
    const last = ctx.sessionManager.getBranch().findLast(e => e.type === "custom" && e.customType === "statusline-lines");
    const totals = last?.type === "custom" ? last.data as { added: number; removed: number } : undefined;
    added = totals?.added ?? 0;
    removed = totals?.removed ?? 0;
  });

  pi.on("tool_call", async (event, ctx) => {
    if (!ctx.hasUI || !isToolCallEventType("write", event)) return;
    const { path, content } = event.input;
    const file = resolve(ctx.cwd, path.replace(/^~\//, `${homedir()}/`));
    const info = await stat(file).catch(() => undefined);
    if (!info) {
      writes.set(event.toolCallId, [content.match(/\n|[^\n]$/g)?.length ?? 0, 0]);
      return;
    }
    if (!info.isFile()) return;
    const diff = exec("git", ["diff", "--no-index", "--no-ext-diff", "--no-textconv", "--numstat", "--", file, "-"], { timeout: 3000 });
    diff.child.stdin?.on("error", () => {}).end(content);
    // git diff --no-index exits 1 when the files differ.
    const { stdout } = await diff.catch(error => ({ stdout: error.code === 1 ? error.stdout : "" }));
    const counts = /^(\d+)\t(\d+)/.exec(stdout);
    if (counts) writes.set(event.toolCallId, [+counts[1], +counts[2]]);
  });

  pi.on("tool_result", (event, ctx) => {
    if (!ctx.hasUI) return;
    const counts = writes.get(event.toolCallId);
    writes.delete(event.toolCallId);
    if (event.isError) return;
    if (counts) {
      added += counts[0];
      removed += counts[1];
    } else if (isEditToolResult(event) && event.details?.diff) {
      added += event.details.diff.match(/^\+/gm)?.length ?? 0;
      removed += event.details.diff.match(/^-/gm)?.length ?? 0;
    } else return;
    pi.appendEntry("statusline-lines", { added, removed });
  });

  return () => added || removed ? `${green(`+${added}`)} ${red(`-${removed}`)}` : "";
}
