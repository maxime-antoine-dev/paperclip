// What the cards and the blocks show beside a capsule (lot 5): its open comments, and who
// else has it open. Given once by the project page, read by each card and block.

import { createContext, useContext } from 'react';
import { t } from '../lib/i18n.ts';

export type CapsuleMarks = {
  /** Open (unresolved) comments per capsule. */
  comments: ReadonlyMap<string, number>;
  /** The names of the others who have the capsule open. */
  here: ReadonlyMap<string, string[]>;
  /** Lot 29: whether some AI can take up a request, so "waiting for AI" means something. */
  anyAi: boolean;
};

const NONE: CapsuleMarks = { comments: new Map(), here: new Map(), anyAi: false };
export const CapsuleMarksContext = createContext<CapsuleMarks>(NONE);
export const useCapsuleMarks = () => useContext(CapsuleMarksContext);

/** "Ann has it open", "Ann and Bob have it open". */
export function hereLabel(names: string[]): string {
  if (names.length === 1) return t('{name} has it open', { name: names[0] });
  return t('{names} and {last} have it open', { names: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}
