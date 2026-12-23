import type { CustomEditor, ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { text } from "./style.ts";

const requestId = "statusline";
const changeEvents = [
  "subagents:rpc:v1:ready", "subagent:jobs-changed", "subagent:async-started", "subagent:async-complete",
  "subagent:child-status", "task:subagent:lifecycle",
];

export function subagentsSegment(pi: ExtensionAPI) {
  let refresh: (() => void) | undefined;
  pi.on("tool_execution_update", () => { refresh?.(); });
  pi.on("tool_execution_end", () => { refresh?.(); });

  return (requestRender: () => void) => {
    let active = 0;
    let pending: NodeJS.Timeout | undefined;
    const poll = () => {
      pending ??= setTimeout(() => {
        pending = undefined;
        pi.events.emit("subagents:rpc:v1:request", { version: 1, requestId, method: "status" });
      }, 250);
    };
    const subscriptions = [
      pi.events.on(`subagents:rpc:v1:reply:${requestId}`, reply => {
        const { success, data } = reply as { success: boolean; data?: { fleet?: { totalActive: number } } };
        if (!success) return;
        active = data?.fleet?.totalActive ?? 0;
        requestRender();
      }),
      ...changeEvents.map(event => pi.events.on(event, poll)),
    ];
    refresh = poll;
    poll();
    const timer = setInterval(poll, 60000);

    return {
      render: () => active ? text(`${active} subagent${active === 1 ? "" : "s"}`) : "",
      dispose() {
        refresh = undefined;
        clearTimeout(pending);
        clearInterval(timer);
        for (const off of subscriptions) off();
      },
    };
  };
}

export function openSubagents(editor: CustomEditor) {
  // Submitting a command clears the editor while the agent is streaming.
  const draft = editor.getExpandedText();
  editor.onSubmit?.("/subagents-fleet");
  editor.setText(draft);
}
