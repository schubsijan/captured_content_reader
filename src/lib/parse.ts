import type { ArticleMeta, ArticleNote, Highlight, HighlightType } from "#lib/core/types.js";

// Prüft die Rohdaten aus den JSON-Dateien und füllt fehlende Felder wie die
// Flutter-Version (`*.fromJson`). Wirft `ParseError` bei ungültigen Daten.

export class ParseError extends Error {}

type Obj = Record<string, unknown>;

function obj(v: unknown, what: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new ParseError(`${what}: kein Objekt`);
  }
  return v as Obj;
}

function str(o: Obj, key: string): string {
  const v = o[key];
  if (typeof v !== "string") throw new ParseError(`„${key}“ fehlt oder ist kein Text`);
  return v;
}

function optStr(o: Obj, key: string): string | null {
  const v = o[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new ParseError(`„${key}“ ist kein Text`);
  return v;
}

function num(o: Obj, key: string, fallback?: number): number {
  const v = o[key];
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  if (typeof v !== "number") throw new ParseError(`„${key}“ fehlt oder ist keine Zahl`);
  return v;
}

function strList(o: Obj, key: string): string[] {
  const v = o[key];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ParseError(`„${key}“ ist keine Liste`);
  return v.map(String);
}

function list(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new ParseError(`${what}: keine Liste`);
  return v;
}

export function parseMeta(raw: unknown): ArticleMeta {
  const o = obj(raw, "meta.json");
  const savedAt = str(o, "savedAt");
  const isRead = o.isRead === true;
  // Wie Flutter: ältere Dateien kennen nur `isRead`, dann gilt `savedAt` als Lesedatum.
  const readAt = optStr(o, "readAt") ?? (isRead ? savedAt : null);
  return {
    uuid: str(o, "uuid"),
    url: str(o, "url"),
    title: str(o, "title"),
    siteName: optStr(o, "siteName"),
    publishedAt: optStr(o, "publishedAt"),
    authors: strList(o, "authors"),
    tags: strList(o, "tags"),
    savedAt,
    isRead: readAt !== null,
    readAt,
    progress: num(o, "progress", 0),
    note: optStr(o, "note"),
    readerMode: o.readerMode === true,
  };
}

export function parseHighlights(raw: unknown): Highlight[] {
  return list(raw, "highlights.json").map((item, i) => {
    const o = obj(item, `Highlight ${i}`);
    const type = optStr(o, "type") ?? "highlight";
    if (type !== "highlight" && type !== "underline") {
      throw new ParseError(`Highlight ${i}: unbekannter Typ „${type}“`);
    }
    return {
      id: str(o, "id"),
      text: str(o, "text"),
      xpath: str(o, "xpath"),
      textNodeIndex: num(o, "textNodeIndex", 0),
      startOffset: num(o, "startOffset"),
      endOffset: num(o, "endOffset"),
      color: str(o, "color"),
      type: type as HighlightType,
      note: optStr(o, "note"),
      tags: strList(o, "tags"),
    };
  });
}

export function parseNotes(raw: unknown): ArticleNote[] {
  return list(raw, "notes.json").map((item, i) => {
    const o = obj(item, `Notiz ${i}`);
    return {
      id: str(o, "id"),
      content: str(o, "content"),
      createdAt: str(o, "createdAt"),
      tags: strList(o, "tags"),
    };
  });
}
