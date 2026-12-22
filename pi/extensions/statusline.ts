import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify, stripVTControlCharacters } from "node:util";
import { CustomEditor, isEditToolResult, isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { hyperlink, sliceByColumn, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const exec = promisify(execFile);
const color = (rgb: string) => (value: string) => `\x1b[1;38;2;${rgb}m${value}\x1b[0m`;
const text = color("229;233;240");
const blue = color("129;161;193");
const green = color("163;190;140");
const yellow = color("235;203;139");
const red = color("191;97;106");
const sep = blue("»") + " ";
const ciIcon = "";
const tokens = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function link(label: string, url: string) {
  const underline = "\x1b[4:4m";
  const styled = label.replaceAll("\x1b[0m", `\x1b[0m${underline}`);
  return hyperlink(`${underline}${styled}\x1b[24m`, url);
}

function ticket(name: string) {
  return name.match(/(?:^|[^a-z0-9])([a-z]+-\d+)(?![a-z0-9])/i)?.[1].toLowerCase();
}

function shortName(name: string, width: number) {
  const size = visibleWidth(name);
  if (size <= width) return name;
  const tail = Math.floor(width / 3);
  return sliceByColumn(name, 0, width - tail - 1, true) + "…" + sliceByColumn(name, size - tail, tail, true);
}

function gitStatus(output: string) {
  const staged = /^[12] [^.]/m.test(output) ? "+" : "";
  const modified = /^[12] .[^.]/m.test(output) ? "!" : "";
  const untracked = /^\? /m.test(output) ? "?" : "";
  const conflict = /^u /m.test(output) ? "✗" : "";
  const [, ahead, behind] = output.match(/^# branch\.ab \+(\d+) -(\d+)/m) ?? [];
  const up = Number(ahead) ? `⇡${ahead}` : "";
  const down = Number(behind) ? `⇣${behind}` : "";
  const sync = (up && down ? "⇕" : "") + up + down;
  const flags = conflict + staged + modified + untracked + sync;
  return flags && red(`[${flags}]`);
}

function pullRequest(output = "") {
  const [number, url, decision, ...reviews] = output.split("\t");
  if (!url) return "";
  const approvals = reviews.filter(state => state === "APPROVED").length;
  let review = yellow("◌");
  if (decision === "CHANGES_REQUESTED" || (!decision && reviews.includes("CHANGES_REQUESTED"))) review = red("✗");
  else if (decision === "APPROVED" || (!decision && approvals)) review = "";
  if (approvals || decision === "APPROVED") review += green(`✓${approvals || ""}`);
  return link(`${text(` #${number}`)} ${review}`, url);
}

function ciHistory(output: string) {
  const commits = new Map<string, { pending: boolean; failed: boolean; url: string }>();
  for (const line of output.split("\n")) {
    const [sha, status, conclusion, url] = line.split("\t");
    if (!url) continue;
    const pending = status !== "completed";
    const failed = ["failure", "cancelled", "timed_out", "action_required"].includes(conclusion);
    const previous = commits.get(sha);
    if (previous?.pending || (previous && !pending && (previous.failed || !failed))) continue;
    commits.set(sha, { pending, failed, url });
  }
  const runs = [...commits.values()];
  const pending = runs.filter(r => r.pending).map(r => link(yellow("◌"), r.url));
  const done = runs.filter(r => !r.pending).slice(0, 5).map(r => link(r.failed ? red("●") : green("●"), r.url));
  return [...pending, ...done].join("") || "–";
}

export default function (pi: ExtensionAPI) {
  let added = 0, removed = 0;
  let refreshStatus: (() => void) | undefined;
  pi.on("agent_end", () => { refreshStatus?.(); });

  const writes = new Map<string, [number, number]>();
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

  pi.on("session_start", (_, ctx) => {
    if (!ctx.hasUI) return;
    const last = ctx.sessionManager.getBranch().findLast(e => e.type === "custom" && e.customType === "statusline-lines");
    const totals = last?.type === "custom" ? last.data as { added: number; removed: number } : undefined;
    added = totals?.added ?? 0;
    removed = totals?.removed ?? 0;

    ctx.ui.setFooter((tui, _theme, data) => {
      const cwd = ctx.cwd;
      const clean = (s: string) => s.replace(/[\x00-\x1f\x7f]/g, "?");
      let folder = clean(basename(cwd) || cwd);
      let worktree = "";
      let zedUrl = "";
      let status = "", pr = "", ci = "", branchUrl = "", actionsUrl = "";
      let monitorStart = 0, monitorEnd = 0;
      let controller = new AbortController();
      const run = (cmd: string, ...args: string[]) => exec(cmd, args, { cwd, timeout: 10000, signal: controller.signal })
        .then(({ stdout }) => stdout.trim()).catch(() => undefined);

      const paths = run("git", "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir");
      refreshStatus = async () => {
        const { signal } = controller;
        if (!data.getGitBranch()) return;
        const changes = await run("git", "--no-optional-locks", "status", "--porcelain=v2", "--branch");
        if (signal.aborted) return;
        status = gitStatus(changes ?? "");
        tui.requestRender();
      };

      async function refresh() {
        const { signal } = controller;
        refreshStatus?.();
        const [root, common] = (await paths ?? "").split("\n");
        if (signal.aborted) return;
        zedUrl = `zed://file${pathToFileURL(root || cwd).pathname}`;
        const branch = data.getGitBranch();
        if (common && dirname(common) !== root) {
          folder = clean(basename(dirname(common)));
          const id = ticket(basename(root));
          worktree = id && id === ticket(branch ?? "") ? "" : clean(relative(dirname(root), cwd));
        }
        tui.requestRender();
        if (!branch || branch === "detached") return;
        void run("gh", "api", "graphql", "-F", "owner={owner}", "-F", "repo={repo}", "-f", `ref=refs/heads/${branch}`,
          "-f", "query=query($owner:String!,$repo:String!,$ref:String!){repository(owner:$owner,name:$repo){url ref(qualifiedName:$ref){name}}}",
          "--jq", ".data.repository | [.url, .ref.name] | @tsv").then(output => {
          if (signal.aborted) return;
          const [repo, remote] = output?.split("\t") ?? [];
          branchUrl = repo && remote === branch ? `${repo}/tree/${branch.split("/").map(encodeURIComponent).join("/")}` : "";
          actionsUrl = repo ? `${repo}/actions?query=${encodeURIComponent(`branch:${branch}`)}` : "";
          tui.requestRender();
        });
        void run("gh", "pr", "view", "--json", "number,url,state,reviewDecision,latestReviews", "--jq",
          'select(.state == "OPEN") | [.number, .url, .reviewDecision, .latestReviews[].state] | @tsv'
        ).then(output => {
          if (signal.aborted) return;
          pr = pullRequest(output);
          tui.requestRender();
        });
        if (!root || !existsSync(join(root, ".github/workflows"))) return;
        ci ||= text("…");
        tui.requestRender();
        const runs = await run("gh", "run", "list", "--branch", branch, "--limit", "50",
          "--json", "headSha,status,conclusion,url", "--jq", ".[] | [.headSha, .status, .conclusion, .url] | @tsv");
        if (signal.aborted) return;
        ci = runs === undefined ? yellow("?") : ciHistory(runs);
        tui.requestRender();
      }

      void refresh();
      const timer = setInterval(refresh, 60000);
      const unsubscribe = data.onBranchChange(() => {
        controller.abort();
        controller = new AbortController();
        status = pr = ci = branchUrl = actionsUrl = "";
        tui.requestRender();
        void refresh();
      });

      return {
        dispose() {
          refreshStatus = undefined;
          unsubscribe();
          clearInterval(timer);
          controller.abort();
        },
        invalidate() {},
        handleMouse(event) {
          if (event.button !== "left" || event.x < monitorStart || event.x >= monitorEnd) return;
          const editor = tui.getFocusedComponent();
          if (!(editor instanceof CustomEditor)) return;
          if (event.type === "click") editor.onExtensionShortcut?.("\x1b[1;2B");
          return { handled: true };
        },
        render(width) {
          const model = `${text(`󰚩 ${ctx.model?.id ?? "no model"}`)} ${pi.getThinkingLevel()}`;
          const branch = data.getGitBranch();
          const usage = ctx.getContextUsage();
          const percent = usage?.percent;
          const limit = usage?.contextWindow ?? ctx.model?.contextWindow;
          const used = Math.round(percent ?? 0);
          const filled = Math.max(0, Math.min(10, Math.round(used / 10)));
          const paint = used >= 80 ? red : used >= 50 ? yellow : green;
          const bar = paint("▰".repeat(filled) + "▱".repeat(10 - filled));
          const pct = percent === null ? "?%" : `${used}%`;
          const context = limit ? `${pct} of ${tokens.format(limit)}` : pct;
          const words = folder.split(/[-_. ]+/).filter(Boolean);
          const repo = visibleWidth(folder) > 20 && words.length > 1
            ? words.map(word => [...word][0]).join("") : shortName(folder, 20);
          const dir = text(` ${repo}`) + (worktree ? ` 󰙅 ${shortName(worktree, 23)}` : "");
          const background = data.getExtensionStatuses().get("background-tasks") ?? "";
          const running = stripVTControlCharacters(background).match(/\b(\d+) running\b/)?.[1];
          const fields = {
            model, bg: text(running ? `${running} monitor${running === "1" ? "" : "s"}` : "no monitors"),
            dir, branch: branch ? text(` ${shortName(branch, 23)}`) : "", pr,
            context: `${bar} ${text(context)}`,
            lines: added || removed ? `${green(`+${added}`)} ${red(`-${removed}`)}` : "",
            ci: ci ? `${actionsUrl ? link(text(ciIcon), actionsUrl) : text(ciIcon)} ${ci}` : "",
            zed: zedUrl ? link(text("Open in Zed"), zedUrl) : "",
          };
          monitorStart = visibleWidth(`${model} ${sep}`);
          monitorEnd = monitorStart + visibleWidth(fields.bg);
          const line = () => Object.values(fields).filter(Boolean).join(` ${sep}`);
          const flags = status ? ` ${status}` : "";
          const available = width - visibleWidth(flags);
          if (visibleWidth(line()) > available) fields.context = paint(context);
          for (const key of ["branch", "dir"] as const) {
            const extra = visibleWidth(line()) - available;
            if (extra <= 0) break;
            const room = Math.max(6, visibleWidth(fields[key]) - extra);
            fields[key] = key === "branch" && branch
              ? text(` ${shortName(branch, room - visibleWidth(" "))}`)
              : truncateToWidth(fields[key], room, "…");
          }
          if (visibleWidth(line()) > available) fields.ci = truncateToWidth(fields.ci, visibleWidth(ciIcon) + 2, "");
          for (const key of ["lines", "zed", "pr"] as const) {
            if (visibleWidth(line()) <= available) break;
            fields[key] = "";
          }
          if (branchUrl) fields.branch = link(fields.branch, branchUrl);
          fields.branch += flags;
          return [truncateToWidth(line(), width)];
        },
      };
    });
  });
}
