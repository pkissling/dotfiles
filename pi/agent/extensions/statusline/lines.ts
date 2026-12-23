import { green, red } from "./style.ts";

export function linesSegment(numstat = "") {
  let added = 0, removed = 0;
  for (const line of numstat.split("\n")) {
    const counts = /^(\d+)\t(\d+)\t/.exec(line);
    if (!counts) continue;
    added += Number(counts[1]);
    removed += Number(counts[2]);
  }
  return added || removed ? `${green(`+${added}`)} ${red(`-${removed}`)}` : "";
}
