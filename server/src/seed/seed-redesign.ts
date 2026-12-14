/** Redesign demo data (Figma 49–55): a few friend and circle posts, likes, comments and 1:1 messages for the demo user. Runs once. */
export async function redesignDemo(db: any, demoId: string) {
  await redesignMoney(db, demoId);
  await redesignUtil(db, demoId);
  if (await db.post.count({ where: { userId: demoId } })) return;
  const friends: string[] = (await db.friendship.findMany({ where: { userId: demoId, status: 'ACCEPTED' }, select: { friendId: true } })).map((f: any) => f.friendId);
  const circles: string[] = (await db.circleMember.findMany({ where: { userId: demoId, status: 'ACTIVE' }, select: { circleId: true } })).map((m: any) => m.circleId);
  const ago = (h: number) => new Date(Date.now() - h * 3_600_000);
  const card = (score: number, streak: number) => ({ score, streak, done: 6, total: 7, line: { en: 'Fajr · Morning walk · Water 8/8', bn: 'ফজর · সকালের হাঁটা · পানি ৮/৮' } });
  const posts: any[] = [];
  const add = async (userId: string, body: string, h: number, extra: object = {}) => { posts.push(await db.post.create({ data: { userId, body, createdAt: ago(h), ...extra } })); };
  if (friends[0]) await add(friends[0], 'টানা ৩০ দিন ফজর পড়লাম আলহামদুলিল্লাহ! 🎉', 2, { card: card(92, 30) });
  if (friends[1]) await add(friends[1], 'আজ প্রথমবার ৫ কিমি হাঁটলাম। কে কে সাথে আছেন?', 5);
  if (friends[2]) await add(friends[2], 'পরীক্ষার আগে ২৫ মিনিটের ফোকাস সেশন সত্যি কাজ করে।', 26);
  await add(demoId, 'আজ ১৪ দিনের ধারা হলো! ছোট ছোট কাজ করেই এগোচ্ছি। 💪', 30, { card: card(78, 14) });
  if (circles[0]) {
    if (friends[0]) await add(friends[0], 'কাল সকাল ৬টায় পার্কের গেটে দেখা হচ্ছে সবার সাথে।', 8, { audience: 'CIRCLE', circleId: circles[0] });
    await add(demoId, 'এই সপ্তাহে সবাই মিলে ২০০ কিমি হাঁটা হলো!', 20, { audience: 'CIRCLE', circleId: circles[0] });
  }
  const people = [demoId, ...friends];
  for (const [i, p] of posts.entries()) {
    for (const u of people.slice(0, 2 + (i % 3))) if (u !== p.userId) await db.postLike.create({ data: { postId: p.id, userId: u } }).catch(() => undefined);
  }
  if (posts[0]) await db.postComment.createMany({ data: [{ postId: posts[0].id, userId: demoId, body: 'মাশাআল্লাহ! চালিয়ে যাও।', createdAt: ago(1.5) }] });
  if (friends[0]) {
    const f = friends[0];
    await db.directMessage.createMany({ data: [
      { fromId: f, toId: demoId, body: 'কাল ভোরে হাঁটতে যাবি?', createdAt: ago(3), readAt: ago(2.9) },
      { fromId: demoId, toId: f, body: 'হ্যাঁ! কয়টায়?', createdAt: ago(2.8) },
      { fromId: f, toId: demoId, body: '৫:৪৫ এ পার্কের গেটে', createdAt: ago(2.7), readAt: ago(2.6) },
      { fromId: demoId, toId: f, body: '', kind: 'CARD', card: card(78, 14), createdAt: ago(2.5) },
      { fromId: f, toId: demoId, body: 'মাশাআল্লাহ! চালিয়ে যা 💪', createdAt: ago(0.5) },
      { fromId: f, toId: demoId, body: 'চল কাল ভোরে একসাথে হাঁটি', createdAt: ago(0.2) },
    ] });
  }
  if (friends[1]) await db.directMessage.createMany({ data: [{ fromId: friends[1], toId: demoId, body: 'ঠিক আছে, ধন্যবাদ!', createdAt: ago(20), readAt: ago(19) }] });
}

/** Figma 60/64: wallet numbers and notes, bill icons, one instalment. Runs once (skips if an EMI exists). */
async function redesignMoney(db: any, userId: string) {
  if (await db.bill.count({ where: { userId, kind: 'EMI' } })) return;
  await db.account.updateMany({ where: { userId, kind: 'CASH' }, data: { note: 'হাতে' } });
  await db.account.updateMany({ where: { userId, kind: 'MOBILE', name: 'bKash' }, data: { number: '01712345521' } });
  await db.account.updateMany({ where: { userId, kind: 'BANK' }, data: { note: 'সঞ্চয়ী হিসাব' } });
  await db.bill.updateMany({ where: { userId, title: 'Electricity' }, data: { icon: 'zap' } });
  await db.bill.updateMany({ where: { userId, title: 'Internet' }, data: { icon: 'globe' } });
  await db.bill.updateMany({ where: { userId, title: 'Mobile recharge' }, data: { icon: 'smartphone' } });
  await db.bill.createMany({ data: [
    { userId, title: 'Gas bill', amount: '1080', dueDay: 15, icon: 'flame' },
    { userId, title: 'Phone instalment', amount: '2500', dueDay: 20, kind: 'EMI', icon: 'smartphone', installments: 12, paidCount: 4 },
    { userId, title: 'House rent', amount: '12000', dueDay: 1, icon: 'house', paidMonth: new Date().toISOString().slice(0, 7) },
  ] });
}

/** Figma 65/66: urgent todos with times and tagged notes. Runs once (skips if any note has a tag). */
async function redesignUtil(db: any, userId: string) {
  if (await db.note.count({ where: { userId, tag: { not: null } } })) return;
  const notes = await db.note.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } });
  const tags = ['PERSONAL', 'WORK', 'READING'];
  for (const [i, n] of notes.entries()) await db.note.update({ where: { id: n.id }, data: { tag: tags[i % 3] } });
  const today = new Date(); const d = (k: number) => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + k));
  await db.todo.createMany({ data: [
    { userId, title: 'Pay the electricity bill', priority: 'URGENT', dueDate: d(0), dueTime: '18:00' },
    { userId, title: 'Submit the office report', priority: 'URGENT', dueDate: d(0), dueTime: '17:00' },
    { userId, title: 'Laptop servicing', dueDate: d(3) },
    { userId, title: 'Order the book', dueDate: d(5) },
  ] });
}
