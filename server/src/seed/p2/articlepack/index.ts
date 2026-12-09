import { a1 } from './a1'; import { a2 } from './a2'; import { a3 } from './a3'; import { a4 } from './a4'; import { a5 } from './a5';
import { a6 } from './a6'; import { a7 } from './a7'; import { a8 } from './a8'; import { a9 } from './a9'; import { a10 } from './a10';
import { a11 } from './a11'; import { a12 } from './a12'; import { a13 } from './a13'; import { a14 } from './a14'; import { a15 } from './a15';
import { words } from './types';

const all = [...a1, ...a2, ...a3, ...a4, ...a5, ...a6, ...a7, ...a8, ...a9, ...a10, ...a11, ...a12, ...a13, ...a14, ...a15];
/** 30 long-form self-care articles; reading time from the English word count at ~200 words a minute. */
export const longArticles = all.map((a, i) => ({
  id: a.id, area: a.area, title: { en: a.title[0], bn: a.title[1] }, body: { en: a.en.trim(), bn: a.bn.trim() },
  minutes: Math.max(2, Math.round(words(a.en) / 200)), sources: a.sources, status: 'PUBLISHED' as const, sortOrder: i,
}));
