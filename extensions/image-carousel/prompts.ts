import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, Key, matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import type { SaveTarget } from "./prefs.ts";

/** A few lines drawn in place of the help line that take the keys until they are done. */
export interface Prompt {
  handleInput(data: string): void;
  lines(width: number): string[];
}

/**
 * The `/` query field: one input line, prefilled with the user's own query. A line above it shows
 * the query that preferences and the agent already apply, or `notice` when there is one.
 */
export class QueryField implements Prompt {
  /** Shown above the field in place of the hint, e.g. "No images match". */
  notice?: string;
  private readonly input = new Input({ prompt: "/ " });
  private readonly theme: Theme;
  private readonly base: string;

  constructor(theme: Theme, initial: string, base: string, onApply: (text: string) => void, onCancel: () => void) {
    this.theme = theme;
    this.base = base;
    this.input.focused = true;
    // A paste leaves the cursor after the text, where a setValue would leave it at the start.
    if (initial) this.input.handleInput(`\x1b[200~${initial}\x1b[201~`);
    this.input.onSubmit = (text) => onApply(text);
    this.input.onEscape = onCancel;
  }

  handleInput(data: string): void {
    this.notice = undefined;
    this.input.handleInput(data);
  }

  lines(width: number): string[] {
    const t = this.theme;
    const top = this.notice
      ? t.fg("warning", this.notice)
      : t.fg("dim", `${this.base ? `already applied: ${this.base} · ` : ""}your terms are added to it · enter apply · esc cancel`);
    return [truncateToWidth(top, width, "…"), ...this.input.render(width).map((line) => truncateToWidth(line, width, ""))];
  }
}

/** One place the `S` prompt can save the view to. */
export interface SaveChoice {
  key: string;
  label: string;
  target: SaveTarget;
}

/** The `S` prompt: pressing a choice's key saves, Escape cancels; nothing else does anything. */
export class SavePrompt implements Prompt {
  private readonly theme: Theme;
  private readonly summary: string;
  private readonly choices: SaveChoice[];
  private readonly onChoose: (target: SaveTarget) => void;
  private readonly onCancel: () => void;

  constructor(theme: Theme, summary: string, choices: SaveChoice[], onChoose: (target: SaveTarget) => void, onCancel: () => void) {
    this.theme = theme;
    this.summary = summary;
    this.choices = choices;
    this.onChoose = onChoose;
    this.onCancel = onCancel;
  }

  handleInput(data: string): void {
    if (matchesKey(data, Key.escape)) return this.onCancel();
    const choice = this.choices.find((c) => c.key === data);
    if (choice) this.onChoose(choice.target);
  }

  lines(width: number): string[] {
    const t = this.theme;
    return [
      t.fg("accent", `Save this view (${this.summary}) as:`),
      ...this.choices.map((c) => `  ${t.fg("accent", c.key)}  ${c.label}`),
      t.fg("dim", "esc cancel"),
    ].map((line) => truncateToWidth(line, width, "…"));
  }
}
