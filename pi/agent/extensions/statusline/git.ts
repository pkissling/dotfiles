import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { icons } from "./icons.ts";
import { linesSegment } from "./lines.ts";
import { green, link, red, shortName, text, yellow } from "./style.ts";

const exec = promisify(execFile);
const branchIconWidth = visibleWidth(`${icons.branch} `);
const clean = (s: string) => s.replace(/[\x00-\x1f\x7f]/g, "?");

interface BranchSource {
  getGitBranch(): string | null | undefined;
  onBranchChange(callback: () => void): () => void;
}

function ticket(name: string) {
  return name.match(/(?:^|[^a-z0-9])([a-z]+-\d+)(?![a-z0-9])/i)?.[1].toLowerCase();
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
  return link(`${text(`${icons.pr} #${number}`)} ${review}`, url);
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

export function gitSegments(pi: ExtensionAPI) {
  let refreshStatus: (() => void) | undefined;
  pi.on("agent_end", () => { refreshStatus?.(); });

  return (cwd: string, data: BranchSource, requestRender: () => void) => {
    let folder = clean(basename(cwd) || cwd);
    let worktree = "", zedUrl = "", repoUrl = "";
    let status = "", lines = "", pr = "", ci = "", branchUrl = "", actionsUrl = "";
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
      const base = changes?.includes("# branch.oid (initial)") ? "--cached" : "HEAD";
      const diff = await run("git", "diff", "--no-ext-diff", "--no-textconv", "--numstat", base, "--");
      if (signal.aborted) return;
      lines = linesSegment(diff);
      requestRender();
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
      requestRender();
      if (!branch || branch === "detached") return;
      void run("gh", "api", "graphql", "-F", "owner={owner}", "-F", "repo={repo}", "-f", `ref=refs/heads/${branch}`,
        "-f", "query=query($owner:String!,$repo:String!,$ref:String!){repository(owner:$owner,name:$repo){url ref(qualifiedName:$ref){name}}}",
        "--jq", ".data.repository | [.url, .ref.name] | @tsv").then(output => {
        if (signal.aborted) return;
        const [repo, remote] = output?.split("\t") ?? [];
        repoUrl = repo || repoUrl;
        branchUrl = repo && remote === branch ? `${repo}/tree/${branch.split("/").map(encodeURIComponent).join("/")}` : "";
        actionsUrl = repo ? `${repo}/actions?query=${encodeURIComponent(`branch:${branch}`)}` : "";
        requestRender();
      });
      void run("gh", "pr", "view", "--json", "number,url,state,reviewDecision,latestReviews", "--jq",
        'select(.state == "OPEN") | [.number, .url, .reviewDecision, .latestReviews[].state] | @tsv'
      ).then(output => {
        if (signal.aborted) return;
        pr = pullRequest(output);
        requestRender();
      });
      if (!root || !existsSync(join(root, ".github/workflows"))) return;
      ci ||= text("…");
      requestRender();
      const runs = await run("gh", "run", "list", "--branch", branch, "--limit", "50",
        "--json", "headSha,status,conclusion,url", "--jq", ".[] | [.headSha, .status, .conclusion, .url] | @tsv");
      if (signal.aborted) return;
      ci = runs === undefined ? yellow("?") : ciHistory(runs);
      requestRender();
    }

    void refresh();
    const timer = setInterval(refresh, 60000);
    const unsubscribe = data.onBranchChange(() => {
      controller.abort();
      controller = new AbortController();
      status = lines = pr = ci = branchUrl = actionsUrl = "";
      requestRender();
      void refresh();
    });

    return {
      dir() {
        const words = folder.split(/[-_. ]+/).filter(Boolean);
        const repo = visibleWidth(folder) > 20 && words.length > 1
          ? words.map(word => [...word][0]).join("") : shortName(folder, 20);
        return text(`${icons.dir} ${repo}`) + (worktree ? ` ${icons.worktree} ${shortName(worktree, 23)}` : "");
      },
      branch(room = 23 + branchIconWidth) {
        const branch = data.getGitBranch();
        return branch ? text(`${icons.branch} ${shortName(branch, room - branchIconWidth)}`) : "";
      },
      linkDir: (label: string) => repoUrl ? link(label, repoUrl) : label,
      linkBranch: (label: string) => branchUrl ? link(label, branchUrl) : label,
      flags: () => status ? ` ${status}` : "",
      lines: () => lines,
      pr: () => pr,
      ci: () => ci ? `${actionsUrl ? link(text(icons.ci), actionsUrl) : text(icons.ci)} ${ci}` : "",
      zed: () => zedUrl ? link(text(`${icons.open} Zed`), zedUrl) : "",
      dispose() {
        refreshStatus = undefined;
        unsubscribe();
        clearInterval(timer);
        controller.abort();
      },
    };
  };
}
