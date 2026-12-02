// What the cards and the blocks show beside a capsule (lot 5): its open comments, and who
// else has it open. Given once by the project page, read by each card and block.

import { createContext, useContext } from 'react';
import { t } from '../lib/i18n.ts';

export type CapsuleMarks = {
  /** Open (unresolved) comments per capsule. */
  comments: ReadonlyMap<string, number>;
  /** The names of the others who have the capsule open. */
  here: ReadonlyMap<string, string[]>;
};

const NONE: CapsuleMarks = { comments: new Map(), here: new Map() };
export const CapsuleMarksContext = createContext<CapsuleMarks>(NONE);
export const useCapsuleMarks = () => useContext(CapsuleMarksContext);

/** "Ann has it open", "Ann and Bob have it open". */
export function hereLabel(names: string[]): string {
  if (names.length === 1) return t('{name} has it open', { name: names[0] });
  return t('{names} and {last} have it open', { names: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** The initials shown on a card for who has it open: one or two letters each. */
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
