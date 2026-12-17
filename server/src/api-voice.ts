import { Body, Controller, Post } from '@nestjs/common';
import { Uid } from './common';
import { Db } from './db';
import { Feature } from './features';
import { OwnLists } from './api-own';
import { norm } from './own-lists';
import { parseIntent } from './voice-intent';

/**
 * Voice entry: the phone sends the text it heard (or the person typed); the answer is one thing to save, shown as a
 * confirm card. Nothing is saved here and the text is not kept.
 */
@Controller('voice')
export class VoiceController {
  constructor(private db: Db, private own: OwnLists) {}

  @Feature('home.voiceEntry') @Post('parse') async parse(@Uid() uid: string, @Body() b: { text?: string }) {
    const text = String(b?.text ?? '').slice(0, 200);
    const cats = await this.own.cats(uid, 'MONEY');
    const past = await this.db.transaction.groupBy({ by: ['note', 'categoryId'], where: { userId: uid, note: { not: '' }, categoryId: { not: null } }, _count: { _all: true }, orderBy: { _count: { note: 'desc' } }, take: 300 });
    const learned = past.filter((p) => norm(p.note).length >= 2).map((p) => ({ note: p.note, categoryId: p.categoryId as string, n: p._count._all }));
    const intent = parseIntent(text, cats, learned);
    const cat = intent?.kind === 'MONEY' && intent.categoryId ? cats.find((c) => c.id === intent.categoryId) : null;
    return { intent, category: cat ? { id: cat.id, name: cat.name, icon: cat.icon } : null };
  }
}
