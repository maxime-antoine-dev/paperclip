// What the cards and the blocks show beside a capsule (lot 5): its open comments, and who
// else has it open. Given once by the project page, read by each card and block.

import { createContext, useContext } from 'react';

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
  const who = names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${who} ${names.length > 1 ? 'have' : 'has'} it open`;
}

/** The initials shown on a card for who has it open: one or two letters each. */
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
