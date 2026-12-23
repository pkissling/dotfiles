import { stripVTControlCharacters } from "node:util";
import { CustomEditor, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { contextSegment } from "./statusline/context.ts";
import { gitSegments } from "./statusline/git.ts";
import { icons } from "./statusline/icons.ts";
import { monitorsSegment, openMonitors } from "./statusline/monitors.ts";
import { blue, text } from "./statusline/style.ts";
import { openSubagents, subagentsSegment } from "./statusline/subagents.ts";

const separator = ` ${blue("»")} `;
const clicks: Record<string, (editor: CustomEditor) => void> = { monitors: openMonitors, subagents: openSubagents };

export default function (pi: ExtensionAPI) {
  const mountGit = gitSegments(pi);
  const mountSubagents = subagentsSegment(pi);

  pi.on("session_start", (_, ctx) => {
    if (!ctx.hasUI) return;
    ctx.ui.setFooter((tui, _theme, data) => {
      const requestRender = () => tui.requestRender();
      const git = mountGit(ctx.cwd, data, requestRender);
      const subagents = mountSubagents(requestRender);
      let areas: { start: number; end: number; click: (editor: CustomEditor) => void }[] = [];

      return {
        dispose() {
          git.dispose();
          subagents.dispose();
        },
        invalidate() {},
        handleMouse(event) {
          if (event.button !== "left") return;
          const area = areas.find(({ start, end }) => event.x >= start && event.x < end);
          const editor = tui.getFocusedComponent();
          if (!area || !(editor instanceof CustomEditor)) return;
          if (event.type === "click") area.click(editor);
          return { handled: true };
        },
        render(width) {
          const context = contextSegment(ctx);
          const stash = stripVTControlCharacters(data.getExtensionStatuses().get("pi-stash") ?? "");
          const fields = {
            model: `${text(`${icons.model} ${ctx.model?.id ?? "no model"}`)} ${pi.getThinkingLevel()}`,
            monitors: monitorsSegment(data.getExtensionStatuses().get("background-tasks")),
            subagents: subagents.render(),
            stash: stash && text(stash.replace("📦", icons.stash).replace(/\bdrafts?\b/, "stashed")),
            dir: git.dir(),
            branch: git.branch(),
            pr: git.pr(),
            context: context.full,
            lines: git.lines(),
            ci: git.ci(),
          };
          const line = () => Object.values(fields).filter(Boolean).join(separator);
          const flags = git.flags();
          const available = width - visibleWidth(flags);
          if (visibleWidth(line()) > available) fields.context = context.short;
          for (const key of ["branch", "dir"] as const) {
            const extra = visibleWidth(line()) - available;
            if (extra <= 0) break;
            const room = Math.max(6, visibleWidth(fields[key]) - extra);
            fields[key] = key === "branch" ? git.branch(room) : truncateToWidth(fields[key], room, "…");
          }
          if (visibleWidth(line()) > available) fields.ci = truncateToWidth(fields.ci, visibleWidth(icons.ci) + 2, "");
          for (const key of ["lines", "pr", "subagents"] as const) {
            if (visibleWidth(line()) <= available) break;
            fields[key] = "";
          }
          fields.dir = git.linkDir(fields.dir);
          fields.branch = git.linkBranch(fields.branch) + flags;

          areas = [];
          let start = 0;
          for (const [key, value] of Object.entries(fields)) {
            if (!value) continue;
            const end = start + visibleWidth(value);
            if (clicks[key]) areas.push({ start, end, click: clicks[key] });
            start = end + visibleWidth(separator);
          }
          return [truncateToWidth(line(), width)];
        },
      };
    });
  });
}
