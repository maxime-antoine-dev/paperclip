// The text of a source's document as the routes and AI apps are told it (lot 33).

import type { TextUnit } from './read-text';

/** Where a source's text stands, as the library and AI apps are told it. */
export type SourceTextView = {
  /** `reading`: a document not read yet (stored before lot 33, or being read); `none`: no document. */
  status: 'ok' | 'empty' | 'unsupported' | 'failed' | 'reading' | 'none';
  reason: string;
  unit: TextUnit;
  pages: number;
  chars: number;
};

/** A passage found in a document: its source, its page (from 1) and the words around, the found ones between \u0002 and \u0003. */
export type TextHit = { sourceId: string; page: number; unit: TextUnit; passage: string };

/** The marks around the words found in a passage. */
export const FOUND_START = '\u0002';
export const FOUND_END = '\u0003';

/** A passage with the words found between « and », for an AI app. */
export const markedWords = (passage: string) => passage.replaceAll(FOUND_START, '«').replaceAll(FOUND_END, '»');
