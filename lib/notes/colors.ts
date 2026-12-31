// The highlight colours offered to the reader. highlights.color also allows
// PENCIL (0012_pencil_notes.sql), which isn't drawn over the text.
export const HIGHLIGHT_COLORS = [
  { id: "yellow", fill: "#f2d88a" }, // a warm highlighter on paper, not neon
  { id: "green", fill: "#a9d8a0" },
  { id: "blue", fill: "#a3c9f1" },
  { id: "pink", fill: "#f4a9c4" },
] as const;

/** A note brought back from "Explore further": a tick in the margin, no colour. */
export const PENCIL = "pencil";
const PENCIL_FILL = "#b9b2a6";

export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]["id"];

export function colorFill(color: string): string {
  if (color === PENCIL) return PENCIL_FILL;
  return HIGHLIGHT_COLORS.find((c) => c.id === color)?.fill ?? HIGHLIGHT_COLORS[0].fill;
}
