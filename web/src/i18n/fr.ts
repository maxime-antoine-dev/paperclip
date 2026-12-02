// The French interface (lot 6): one dictionary per part of the app, merged. A key is the
// English text exactly as written in t(); `{name}` placeholders stay as they are. The same
// key in two files must say the same thing (web/test/i18n.test.ts checks it).

import { board } from './fr/board.ts';
import { charts } from './fr/charts.ts';
import { common } from './fr/common.ts';
import { library } from './fr/library.ts';
import { pages } from './fr/pages.ts';
import { write } from './fr/write.ts';

export const FR_PARTS: Readonly<Record<string, Readonly<Record<string, string>>>> = { common, pages, board, charts, library, write };
export const fr: Readonly<Record<string, string>> = Object.assign({}, ...Object.values(FR_PARTS));
