import { hyperlink, sliceByColumn, visibleWidth } from "@earendil-works/pi-tui";

const color = (rgb: string) => (value: string) => `\x1b[1;38;2;${rgb}m${value}\x1b[0m`;
export const text = color("229;233;240");
export const blue = color("129;161;193");
export const green = color("163;190;140");
export const yellow = color("235;203;139");
export const red = color("191;97;106");

export function link(label: string, url: string) {
  const underline = "\x1b[4:4m";
  const styled = label.replaceAll("\x1b[0m", `\x1b[0m${underline}`);
  return hyperlink(`${underline}${styled}\x1b[24m`, url);
}

export function shortName(name: string, width: number) {
  const size = visibleWidth(name);
  if (size <= width) return name;
  const tail = Math.floor(width / 3);
  return sliceByColumn(name, 0, width - tail - 1, true) + "…" + sliceByColumn(name, size - tail, tail, true);
}
