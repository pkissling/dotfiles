import { stripVTControlCharacters } from "node:util";
import type { CustomEditor } from "@earendil-works/pi-coding-agent";
import { text } from "./style.ts";

export function monitorsSegment(status = "") {
  const running = stripVTControlCharacters(status).match(/\b(\d+) running\b/)?.[1];
  return text(running ? `${running} monitor${running === "1" ? "" : "s"}` : "no monitors");
}

export function openMonitors(editor: CustomEditor) {
  editor.onExtensionShortcut?.("\x1b[1;2B");
}
