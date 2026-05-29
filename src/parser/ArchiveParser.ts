/**
 * ArchiveParser
 * -------------
 * Turns the raw archive .txt into a structured model the scenes consume.
 *
 * The source of truth is split on separator lines (runs of '='). Each resulting
 * block is then *classified* by keyword with a structural fallback, so a future
 * archive file using the same conventions still produces sensible scenes.
 *
 * Nothing here is hardcoded to the current file's content - every field is
 * derived, and every scene guards against missing data.
 */

export type SectionType =
  | "ascii"
  | "instructions"
  | "status"
  | "games"
  | "credits"
  | "unknown";

export interface RawSection {
  type: SectionType;
  lines: string[];
}

export interface InstructionGroup {
  title: string;
  steps: string[];
}

export interface ArchiveModel {
  ascii: {
    lines: string[];
    width: number;
  };
  instructions: {
    intro: string[];
    groups: InstructionGroup[];
    tokens: string[]; // folder-ish identifiers used by the scanner scene
  };
  status: {
    lines: string[];
    discordUrl?: string;
    feedback?: string;
    authors?: string;
    verified?: number;
    total?: number;
    untested?: number;
  };
  games: string[];
  credits: {
    title: string;
    body: string[];
    names: string[];
    finalQuote: string;
  };
  sections: RawSection[];
}

const SEPARATOR = /^\s*={6,}\s*$/;

/** True when a block looks like ASCII / ANSI art rather than prose. */
function looksLikeArt(lines: string[]): boolean {
  let wide = 0;
  let arty = 0;
  let total = 0;
  for (const line of lines) {
    if (line.length > 90) wide++;
    for (const ch of line) {
      total++;
      if ("@#%*+=:-.".includes(ch)) arty++;
    }
  }
  return wide >= 6 && total > 0 && arty / total > 0.55;
}

function classify(lines: string[]): SectionType {
  const text = lines.join("\n");
  const lower = text.toLowerCase();
  if (looksLikeArt(lines)) return "ascii";
  if (/games?\s*list/i.test(text)) return "games";
  if (/instructions?/i.test(lower)) return "instructions";
  if (/discord|current state|feedback/i.test(lower)) return "status";
  if (/words|cr[ée]dit|gracias|comunidad|ready to play/i.test(lower)) return "credits";
  return "unknown";
}

function splitSections(raw: string): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    if (SEPARATOR.test(line)) {
      blocks.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  blocks.push(current);
  // Drop blocks that are entirely whitespace.
  return blocks.filter((b) => b.some((l) => l.trim().length > 0));
}

function trimBlank(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines.slice(start, end);
}

function toNumber(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const n = parseInt(s.replace(/[,\s]/g, ""), 10);
  return Number.isFinite(n) ? n : undefined;
}

function parseInstructions(lines: string[]): ArchiveModel["instructions"] {
  const body = trimBlank(lines).filter((l) => !/^instructions?\s*:?\s*$/i.test(l));
  const groups: InstructionGroup[] = [];
  const intro: string[] = [];
  let current: InstructionGroup | null = null;

  for (const rawLine of body) {
    const line = rawLine.trim();
    if (line === "") continue;
    if (/^\d+\s*[-.)]/.test(line)) {
      // numbered step
      if (!current) {
        current = { title: "GENERAL", steps: [] };
        groups.push(current);
      }
      current.steps.push(line.replace(/^\d+\s*[-.)]\s*/, ""));
    } else {
      // group header
      current = { title: line, steps: [] };
      groups.push(current);
    }
  }

  // Derive scanner tokens from group titles, e.g. "FINAL/APK .apk files" -> FINAL/APK
  const tokens: string[] = [];
  for (const g of groups) {
    const m = g.title.match(/^([A-Za-z][A-Za-z0-9]*(?:\s*[-/]\s*[A-Za-z0-9+]+)*)/);
    if (m) {
      const token = m[1].replace(/\s*-\s*/g, "/").replace(/\s+/g, "_").toUpperCase();
      if (token.length >= 2 && !tokens.includes(token)) tokens.push(token);
    }
  }

  return { intro, groups, tokens };
}

function parseStatus(lines: string[]): ArchiveModel["status"] {
  const body = trimBlank(lines);
  const text = body.join("\n");
  const status: ArchiveModel["status"] = { lines: body };

  const url = text.match(/https?:\/\/\S+/);
  if (url) status.discordUrl = url[0];

  const feedback = body.find((l) => /feedback/i.test(l));
  if (feedback) status.feedback = feedback.trim();

  const state = body.find((l) => /current state/i.test(l)) ?? text;
  const ofMatch = state.match(/(\d[\d,]*)[^\d]+of[^\d]+(\d[\d,]*)/i);
  if (ofMatch) {
    status.verified = toNumber(ofMatch[1]);
    status.total = toNumber(ofMatch[2]);
  }
  const untested = state.match(/\+\s*(\d[\d,]*)\s*untested/i);
  if (untested) status.untested = toNumber(untested[1]);

  // Authors: a short line that is not the url / feedback / state line.
  const authors = body.find(
    (l) =>
      l.trim().length > 0 &&
      !/https?:|feedback|current state|discord/i.test(l) &&
      /[A-Za-z]/.test(l) &&
      l.trim().length < 60,
  );
  if (authors) status.authors = authors.trim();

  return status;
}

function parseGames(lines: string[]): string[] {
  return trimBlank(lines)
    .filter((l) => !/^games?\s*list\s*:?\s*$/i.test(l))
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function parseCredits(lines: string[]): ArchiveModel["credits"] {
  const body = trimBlank(lines);
  const title = body[0]?.trim() ?? "PRESERVATION";
  const rest = body.slice(1);

  // Quoted phrases are first-class names (e.g. "El Español", facebook page).
  const quoted: string[] = [];
  for (const l of body) {
    const re = /"([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(l))) quoted.push(m[1].trim());
  }

  // The dense comma-separated line holds the people being credited.
  const names: string[] = [];
  const nameLine = rest.find((l) => (l.match(/,/g)?.length ?? 0) >= 1 && /[A-Z]/.test(l));
  if (nameLine) {
    nameLine
      .split(/,|\sy\s|\sand\s/i)
      .map((s) => s.replace(/["“”.]/g, "").trim())
      .map((s) => s.replace(/^(a\s+la\s+comunidad.*)/i, "").trim())
      .filter((s) => s.length >= 2 && /[A-Za-z]/.test(s))
      .forEach((s) => names.push(s));
  }
  // Ensure quoted entities are represented.
  for (const q of quoted) {
    if (!names.some((n) => n.toLowerCase().includes(q.toLowerCase())) && q.length > 1) {
      names.push(q);
    }
  }

  // Final quote: prefer an explicit quoted "ready to play"; fall back to last quote.
  let finalQuote =
    quoted.find((q) => /ready to play/i.test(q)) ??
    body.find((l) => /ready to play/i.test(l))?.replace(/["“”]/g, "").trim() ??
    quoted[quoted.length - 1] ??
    "ANDROID IS READY TO PLAY";
  finalQuote = finalQuote.trim();

  return { title, body: rest, names: dedupe(names), finalQuote };
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of arr) {
    const k = s.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  }
  return out;
}

export function parseArchive(raw: string): ArchiveModel {
  const blocks = splitSections(raw);
  const sections: RawSection[] = blocks.map((lines) => ({
    type: classify(lines),
    lines,
  }));

  const find = (t: SectionType) => sections.find((s) => s.type === t);

  // Structural fallback for the art block: if classification missed it, take the
  // block with the widest lines.
  let asciiSec = find("ascii");
  if (!asciiSec) {
    asciiSec = [...sections].sort(
      (a, b) => maxWidth(b.lines) - maxWidth(a.lines),
    )[0];
  }
  const asciiLines = asciiSec ? trimBlank(asciiSec.lines) : [];

  // Structural fallback for games: the block with the most short lines.
  let gamesSec = find("games");
  if (!gamesSec) {
    gamesSec = [...sections].sort(
      (a, b) => countListy(b.lines) - countListy(a.lines),
    )[0];
  }

  return {
    ascii: { lines: asciiLines, width: maxWidth(asciiLines) },
    instructions: parseInstructions(find("instructions")?.lines ?? []),
    status: parseStatus(find("status")?.lines ?? []),
    games: parseGames(gamesSec?.lines ?? []),
    credits: parseCredits(find("credits")?.lines ?? []),
    sections,
  };
}

function maxWidth(lines: string[]): number {
  return lines.reduce((m, l) => Math.max(m, l.length), 0);
}

function countListy(lines: string[]): number {
  return lines.filter((l) => {
    const t = l.trim();
    return t.length > 0 && t.length < 60;
  }).length;
}
