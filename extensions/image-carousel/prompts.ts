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

/** An action the agent offers for an image: `name` is returned to the agent, `label` is shown to the user. */
export interface ActionChoice {
  name: string;
  label: string;
}

/**
 * The Enter menu: up to 6 actions for one image, drawn in place of the help line. Up/Down (or `j`/`k`)
 * move, Enter or the action's number chooses, Escape cancels.
 */
export class ActionMenu implements Prompt {
  private cursor = 0;
  private readonly theme: Theme;
  private readonly imageName: string;
  private readonly actions: ActionChoice[];
  private readonly onChoose: (action: ActionChoice) => void;
  private readonly onCancel: () => void;

  constructor(theme: Theme, imageName: string, actions: ActionChoice[], onChoose: (action: ActionChoice) => void, onCancel: () => void) {
    this.theme = theme;
    this.imageName = imageName;
    this.actions = actions;
    this.onChoose = onChoose;
    this.onCancel = onCancel;
  }

  handleInput(data: string): void {
    if (matchesKey(data, Key.escape)) return this.onCancel();
    if (matchesKey(data, Key.up) || data === "k") this.cursor = Math.max(0, this.cursor - 1);
    else if (matchesKey(data, Key.down) || data === "j") this.cursor = Math.min(this.actions.length - 1, this.cursor + 1);
    else if (matchesKey(data, Key.enter)) this.onChoose(this.actions[this.cursor]!);
    else if (data.length === 1 && data >= "1" && Number(data) <= this.actions.length) this.onChoose(this.actions[Number(data) - 1]!);
  }

  lines(width: number): string[] {
    const t = this.theme;
    return [
      ...this.actions.map((a, i) => (i === this.cursor ? t.fg("accent", `▸ ${i + 1} ${a.label}`) : `  ${t.fg("muted", `${i + 1} ${a.label}`)}`)),
      t.fg("dim", `for ${this.imageName} · ↑/↓ enter choose · 1-${this.actions.length} choose · esc cancel`),
    ].map((line) => truncateToWidth(line, width, "…"));
  }
}
