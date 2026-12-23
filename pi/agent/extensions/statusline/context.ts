import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { green, red, text, yellow } from "./style.ts";

const tokens = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function contextSegment(ctx: ExtensionContext) {
  const usage = ctx.getContextUsage();
  const percent = usage?.percent;
  const limit = usage?.contextWindow ?? ctx.model?.contextWindow;
  const used = Math.round(percent ?? 0);
  const filled = Math.max(0, Math.min(10, Math.round(used / 10)));
  const paint = used >= 80 ? red : used >= 50 ? yellow : green;
  const bar = paint("▰".repeat(filled) + "▱".repeat(10 - filled));
  const pct = percent === null ? "?%" : `${used}%`;
  const label = limit ? `${pct} of ${tokens.format(limit)}` : pct;
  return { full: `${bar} ${text(label)}`, short: paint(label) };
}
