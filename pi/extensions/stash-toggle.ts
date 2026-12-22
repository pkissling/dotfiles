import { CustomEditor, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";

class StashEditor extends CustomEditor {
  override handleInput(data: string) {
    // Pi Stash defaults: Ctrl+Shift+S to stash, Ctrl+Shift+R to restore.
    if (matchesKey(data, "ctrl+s")) data = this.getText().trim() ? "\x1b[115;6u" : "\x1b[114;6u";
    super.handleInput(data);
  }
}

export default function (pi: ExtensionAPI) {
  pi.on("session_start", (_, ctx) => {
    ctx.ui.setEditorComponent((tui, theme, keys) => new StashEditor(tui, theme, keys));
  });
}
