// Master Part H.6: the person's own money categories, sub-categories, bazar groups and bazar items.
// Admin defaults stay; everything changed here is this person's alone.
import '../ui/kit.dart';

const catsPath = '/finance/categories';
const itemsPath = '/finance/items';

const Map<String, IconData> catIcons = {
  'circle': LucideIcons.circle, 'home': LucideIcons.house, 'utensils': LucideIcons.utensils, 'basket': LucideIcons.shoppingBasket, 'coffee': LucideIcons.coffee,
  'bus': LucideIcons.bus, 'car': LucideIcons.car, 'fuel': LucideIcons.fuel, 'book': LucideIcons.bookOpen, 'school': LucideIcons.graduationCap,
  'heart-pulse': LucideIcons.heartPulse, 'pill': LucideIcons.pill, 'users': LucideIcons.users, 'baby': LucideIcons.baby, 'gift': LucideIcons.gift,
  'shopping-bag': LucideIcons.shoppingBag, 'shirt': LucideIcons.shirt, 'phone': LucideIcons.smartphone, 'wifi': LucideIcons.wifi, 'zap': LucideIcons.zap,
  'droplet': LucideIcons.droplet, 'flame': LucideIcons.flame, 'wheat': LucideIcons.wheat, 'carrot': LucideIcons.carrot, 'fish': LucideIcons.fish,
  'apple': LucideIcons.apple, 'milk': LucideIcons.milk, 'egg': LucideIcons.egg, 'piggy': LucideIcons.piggyBank, 'banknote': LucideIcons.banknote,
  'briefcase': LucideIcons.briefcase, 'store': LucideIcons.store, 'tractor': LucideIcons.tractor, 'hand-heart': LucideIcons.handHeart, 'moon': LucideIcons.moon,
  'plane': LucideIcons.plane, 'wrench': LucideIcons.wrench, 'paw': LucideIcons.pawPrint, 'sparkles': LucideIcons.sparkles, 'plus': LucideIcons.plus,
};
const catColors = ['#7C5CFC', '#FF8A3D', '#2DB59D', '#3B82F6', '#EC4899', '#EAB308', '#EF4444', '#64748B'];

IconData ownIcon(String? name) => catIcons[name] ?? ic(name);
Color? hexColor(String? hex) => hex == null || hex.length != 7 ? null : Color(int.parse('FF${hex.substring(1)}', radix: 16));

/// The colour a category shows in: the person's pick, else the old defaults.
Color catColor(BuildContext context, Map? c) => hexColor(c?['color']) ?? switch (c?['id']) {
      'cat_food' || 'cat_shopping' => const Color(0xFFFF8A3D), 'cat_rent' || 'cat_savings' || 'cat_salary' => const Color(0xFF2DB59D), _ => context.ds.brand,
    };

/// Old shopping rows carry a plain English group name; new ones carry a bazar group id.
const _oldGroups = {'Groceries': 'bz_rice', 'Vegetables': 'bz_veg', 'Fresh': 'bz_veg', 'Fish and meat': 'bz_fish'};
String groupId(dynamic g) => _oldGroups[g] ?? (g as String? ?? 'bz_other');

void reloadCats(WidgetRef ref) => ref.reload([catsPath, '$catsPath?kind=BAZAR', '/finance/summary', itemsPath]);

class _Dot extends StatelessWidget {
  const _Dot(this.icon, this.color, {this.size = 40});
  final IconData icon;
  final Color color;
  final double size;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, decoration: BoxDecoration(color: color.withValues(alpha: .14), shape: BoxShape.circle), child: Icon(icon, size: size * .46, color: color));
}

/// Name, icon and colour in one sheet. Returns the values, or null when closed.
Future<Map<String, dynamic>?> _catForm(BuildContext context, {required String title, Map? cat, bool askName = true}) {
  final name = TextEditingController(text: cat == null ? '' : lx(cat['name']));
  var icon = (cat?['icon'] as String?) ?? 'circle';
  var color = cat?['color'] as String?;
  return sheet<Map<String, dynamic>>(context, title: title, (c) => StatefulBuilder(builder: (c, set) {
        final ds = c.ds;
        final tint = hexColor(color) ?? ds.brand;
        return SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (askName) ...[Field(t('Name', 'নাম'), name, autofocus: cat == null, hint: t('Tea and snacks', 'চা-নাস্তা')), gap16],
          Tx(t('Icon', 'আইকন'), (ty) => ty.caption, color: ds.text2), gap8,
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final e in catIcons.entries) InkWell(onTap: () => set(() => icon = e.key), customBorder: const CircleBorder(), child: Container(width: 40, height: 40,
                decoration: BoxDecoration(shape: BoxShape.circle, color: icon == e.key ? tint.withValues(alpha: .18) : ds.canvas, border: Border.all(color: icon == e.key ? tint : Colors.transparent, width: 1.5)),
                child: Icon(e.value, size: 18, color: icon == e.key ? tint : ds.text2))),
          ]),
          gap16,
          Tx(t('Colour', 'রং'), (ty) => ty.caption, color: ds.text2), gap8,
          Wrap(spacing: 12, children: [
            for (final h in catColors) InkWell(onTap: () => set(() => color = h), customBorder: const CircleBorder(), child: Semantics(label: t('Colour', 'রং'), selected: color == h, child: Container(width: 32, height: 32,
                decoration: BoxDecoration(shape: BoxShape.circle, color: hexColor(h), border: Border.all(color: color == h ? ds.text : Colors.transparent, width: 2)),
                child: color == h ? const Icon(LucideIcons.check, size: 16, color: Colors.white) : null))),
          ]),
          gap24,
          Btn(t('Save', 'সেভ করুন'), onTap: () {
            if (askName && name.text.trim().isEmpty) return toast(c, t('Write a name.', 'একটি নাম লিখুন।'));
            Navigator.pop(c, {'name': name.text.trim(), 'icon': icon, 'color': color});
          }),
        ]));
      }));
}

/// "+ নতুন ক্যাটাগরি": makes a category without leaving the entry. Returns the new id.
Future<String?> newCategory(BuildContext context, WidgetRef ref, {String type = 'EXPENSE', String kind = 'MONEY', String? parentId}) async {
  final v = await _catForm(context, title: parentId != null ? t('New sub-category', 'নতুন উপ-ক্যাটাগরি') : kind == 'BAZAR' ? t('New bazar group', 'নতুন বাজারের ভাগ') : t('New category', 'নতুন ক্যাটাগরি'));
  if (v == null || !context.mounted) return null;
  String? id;
  final ok = await attempt(context, () async {
    final r = await ref.api.post(catsPath, {...v, 'type': type, 'kind': kind, 'parentId': ?parentId});
    id = (r as Map)['id'] as String?;
  });
  if (ok) reloadCats(ref);
  return ok ? id : null;
}

/// Category chips for a picker: top categories, the open one's sub-categories, then "+ new".
class CategoryChips extends ConsumerWidget {
  const CategoryChips({super.key, required this.cats, required this.value, required this.onChanged, required this.type, this.kind = 'MONEY'});
  final List cats;
  final String? value;
  final ValueChanged<String?> onChanged;
  final String type, kind;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final open = cats.where((c) => c['hidden'] != true && c['type'] == type && (c['kind'] ?? 'MONEY') == kind).toList();
    final tops = open.where((c) => c['parentId'] == null).toList();
    final picked = open.where((c) => c['id'] == value).firstOrNull;
    final topId = picked?['parentId'] ?? picked?['id'];
    final subs = topId == null ? const [] : open.where((c) => c['parentId'] == topId).toList();
    final canAdd = ref.on('money.ownLists');
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final c in tops) Pill(lx(c['name']), selected: c['id'] == topId, onTap: () => onChanged(c['id'] as String)),
        if (canAdd) Pill(t('New category', 'নতুন ক্যাটাগরি'), icon: LucideIcons.plus, onTap: () async {
          final id = await newCategory(context, ref, type: type, kind: kind);
          if (id != null) onChanged(id);
        }),
      ]),
      if (topId != null && (subs.isNotEmpty || canAdd)) ...[
        gap8,
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final c in subs) Pill(lx(c['name']), selected: c['id'] == value, onTap: () => onChanged(c['id'] == value ? topId as String : c['id'] as String)),
          if (canAdd) Pill(t('Sub-category', 'উপ-ক্যাটাগরি'), icon: LucideIcons.plus, onTap: () async {
            final id = await newCategory(context, ref, type: type, kind: kind, parentId: topId as String);
            if (id != null) onChanged(id);
          }),
        ]),
      ],
    ]);
  }
}

// ---- Manage screen -------------------------------------------------------------------------------------------------

class CategoriesScreen extends ConsumerStatefulWidget {
  const CategoriesScreen({super.key, this.tab});
  final String? tab;
  @override
  ConsumerState<CategoriesScreen> createState() => _CategoriesState();
}

class _CategoriesState extends ConsumerState<CategoriesScreen> {
  static const tabs = ['EXPENSE', 'INCOME', 'BAZAR'];
  late int tab = tabs.indexOf(widget.tab ?? 'EXPENSE').clamp(0, 2);

  String get type => tab == 1 ? 'INCOME' : 'EXPENSE';
  String get kind => tab == 2 ? 'BAZAR' : 'MONEY';

  Future<void> patch(String id, Map<String, dynamic> body) async {
    if (await attempt(context, () => ref.api.patch('$catsPath/$id', body))) reloadCats(ref);
  }

  Future<void> remove(Map c, List all) async {
    Map usage = const {};
    if (!await attempt(context, () async => usage = await ref.api.get('$catsPath/${c['id']}/usage') as Map) || !mounted) return;
    final entries = (usage['entries'] ?? 0) as num;
    String? moveTo;
    if (entries > 0) {
      final others = all.where((x) => x['id'] != c['id'] && x['parentId'] != c['id'] && x['hidden'] != true && x['type'] == c['type'] && x['kind'] == c['kind']).toList();
      moveTo = await sheet<String>(context, title: t('Where should its entries go?', 'এর হিসাবগুলো কোথায় যাবে?'), (s) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
            Padding(padding: const EdgeInsets.only(bottom: 8), child: Tx(t('"${lx(c['name'])}" has ${n(entries)} entries. Nothing is lost: pick a category to move them to.', '"${lx(c['name'])}"-এ ${n(entries)}টি হিসাব আছে। কিছুই হারাবে না: এগুলো কোন ক্যাটাগরিতে যাবে বেছে নিন।'), (ty) => ty.bodyS, color: s.ds.text2, max: 4)),
            for (final o in others) RowTile('${o['parentId'] != null ? '   ' : ''}${lx(o['name'])}', lead: _Dot(ownIcon(o['icon']), catColor(s, o), size: 36), onTap: () => Navigator.pop(s, o['id'] as String)),
          ])));
      if (moveTo == null || !mounted) return;
    } else if (!await confirm(context, t('Delete "${lx(c['name'])}"?', '"${lx(c['name'])}" মুছবেন?'), t('It has no entries.', 'এতে কোনো হিসাব নেই।'), t('Delete', 'মুছুন'), danger: true) || !mounted) {
      return;
    }
    final target = moveTo;
    if (await attempt(context, () => ref.api.delete('$catsPath/${c['id']}${target == null ? '' : '?moveTo=$target'}'))) {
      reloadCats(ref);
      ref.reload(['/r/transactions', '/r/shopping']);
      if (mounted) toast(context, entries > 0 ? t('Deleted. The entries were moved.', 'মুছে ফেলা হয়েছে। হিসাবগুলো সরানো হয়েছে।') : t('Deleted', 'মুছে ফেলা হয়েছে'));
    }
  }

  Future<void> open(Map c, List all) async {
    final own = c['own'] == true, hidden = c['hidden'] == true, top = c['parentId'] == null;
    final act = await sheet<String>(context, title: lx(c['name']), (s) => Column(mainAxisSize: MainAxisSize.min, children: [
          RowTile(t('Name, icon and colour', 'নাম, আইকন ও রং'), icon: LucideIcons.pencil, onTap: () => Navigator.pop(s, 'edit')),
          if (top) RowTile(t('Add a sub-category', 'উপ-ক্যাটাগরি যোগ করুন'), icon: LucideIcons.plus, onTap: () => Navigator.pop(s, 'sub')),
          RowTile(hidden ? t('Show again', 'আবার দেখান') : t('Hide from my lists', 'আমার তালিকা থেকে লুকান'), sub: hidden ? null : t('Old entries stay. You can show it again any time.', 'পুরনো হিসাব থাকবে। যেকোনো সময় আবার দেখাতে পারবেন।'), icon: hidden ? LucideIcons.eye : LucideIcons.eyeOff, onTap: () => Navigator.pop(s, 'hide')),
          if (own) RowTile(t('Delete', 'মুছুন'), icon: LucideIcons.trash2, trailColor: Ds.danger, onTap: () => Navigator.pop(s, 'delete'))
          else if (c['renamed'] == true || c['color'] != null) RowTile(t('Put back the original', 'আগের মতো করুন'), icon: LucideIcons.rotateCcw, onTap: () => Navigator.pop(s, 'reset')),
        ]));
    if (act == null || !mounted) return;
    switch (act) {
      case 'edit':
        final v = await _catForm(context, title: t('Edit category', 'ক্যাটাগরি সম্পাদনা'), cat: c);
        if (v != null) await patch(c['id'] as String, v);
      case 'sub': await newCategory(context, ref, type: c['type'] as String, kind: c['kind'] as String, parentId: c['id'] as String);
      case 'hide': await patch(c['id'] as String, {'hidden': !hidden});
      case 'delete': await remove(c, all);
      case 'reset': if (await attempt(context, () => ref.api.post('$catsPath/${c['id']}/reset', {}))) reloadCats(ref);
    }
  }

  @override
  Widget build(BuildContext context) => Load(catsPath, (d) {
        final ds = context.ds;
        final all = d['categories'] as List;
        final mine = all.where((c) => c['type'] == type && c['kind'] == kind).toList();
        final tops = mine.where((c) => c['parentId'] == null && c['hidden'] != true).toList();
        final hidden = mine.where((c) => c['hidden'] == true && (c['parentId'] == null || mine.any((p) => p['id'] == c['parentId'] && p['hidden'] != true))).toList();
        Widget row(Map c, {int? index}) {
          final subs = mine.where((x) => x['parentId'] == c['id'] && x['hidden'] != true).toList();
          return Padding(key: ValueKey(c['id']), padding: const EdgeInsets.symmetric(vertical: 2), child: Column(children: [
            InkWell(onTap: () => open(c, all), borderRadius: BorderRadius.circular(12), child: Padding(padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4), child: Row(children: [
              _Dot(ownIcon(c['icon']), catColor(context, c)), gap12,
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Tx(lx(c['name']), (ty) => ty.titleS),
                if (c['own'] == true) Tx(t('Yours', 'আপনার নিজের'), (ty) => ty.caption, color: ds.brand),
              ])),
              if (index != null) ReorderableDragStartListener(index: index, child: Padding(padding: const EdgeInsets.all(8), child: Icon(LucideIcons.gripVertical, size: 18, color: ds.text2, semanticLabel: t('Drag to reorder', 'টেনে সাজান')))),
            ]))),
            for (final s in subs) InkWell(onTap: () => open(s, all), borderRadius: BorderRadius.circular(12), child: Padding(padding: const EdgeInsets.fromLTRB(52, 6, 4, 6), child: Row(children: [
              Icon(LucideIcons.cornerDownRight, size: 14, color: ds.text2), gap8,
              Expanded(child: Tx(lx(s['name']), (ty) => ty.bodyM)),
              if (s['own'] == true) Tx(t('Yours', 'আপনার নিজের'), (ty) => ty.caption, color: ds.brand),
            ]))),
          ]));
        }
        return Screen(back: true, title: t('My categories', 'আমার ক্যাটাগরি'), bottom: [
          Btn(tab == 2 ? t('New bazar group', 'নতুন বাজারের ভাগ') : t('New category', 'নতুন ক্যাটাগরি'), icon: LucideIcons.plus, onTap: () => newCategory(context, ref, type: type, kind: kind)),
        ], children: [
          SoftTabs([t('Expense', 'খরচ'), t('Income', 'আয়'), t('Bazar', 'বাজার')], index: tab, onChanged: (i) => setState(() => tab = i)),
          Tx(t('Tap one to rename, recolour, hide or add a sub-category. Drag to change the order. Only you see these changes.', 'নাম, রং বদলাতে, লুকাতে বা উপ-ক্যাটাগরি যোগ করতে ট্যাপ করুন। টেনে ক্রম বদলান। এই পরিবর্তন শুধু আপনি দেখবেন।'), (ty) => ty.bodyS, color: ds.text2, max: 4),
          Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), child: ReorderableListView(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), buildDefaultDragHandles: false,
              onReorder: (from, to) async {
                final ids = [for (final c in tops) c['id'] as String];
                final id = ids.removeAt(from);
                ids.insert(to > from ? to - 1 : to, id);
                if (await attempt(context, () => ref.api.post('$catsPath/order', {'ids': ids}))) reloadCats(ref);
              },
              children: [for (final (i, c) in tops.indexed) row(c as Map, index: i)])),
          if (hidden.isNotEmpty) ...[
            Sec(t('Hidden', 'লুকানো')),
            Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), child: Column(children: [
              for (final c in hidden) RowTile(lx(c['name']), lead: _Dot(ownIcon(c['icon']), ds.text2, size: 36), dim: true, trailText: t('Show', 'দেখান'), trailColor: ds.brand, onTap: () => patch(c['id'] as String, {'hidden': false})),
            ])),
          ],
          Center(child: Tx(t('${n(d['used'])} of ${n(d['limit'])} own categories used', 'নিজের ${n(d['limit'])}টির মধ্যে ${n(d['used'])}টি ক্যাটাগরি ব্যবহার হয়েছে'), (ty) => ty.caption, color: ds.text2)),
        ]);
      });
}

// ---- Bazar items ---------------------------------------------------------------------------------------------------

String unitName(List units, String? u) {
  final m = units.where((x) => x['id'] == u || x['bn'] == u || x['en'] == u).firstOrNull;
  return m == null ? (u ?? '') : t(m['en'] as String, m['bn'] as String);
}

/// One sheet for a shopping row: name, amount, unit, price and group. "Remember" keeps it as the person's own item.
Future<void> editShoppingItem(BuildContext context, WidgetRef ref, {Map? row, String? name}) async {
  Map meta = const {};
  List groups = const [];
  if (!await attempt(context, () async {
    meta = await ref.api.get(itemsPath) as Map;
    groups = ((await ref.api.get('$catsPath?kind=BAZAR') as Map)['categories'] as List).where((c) => c['hidden'] != true && c['parentId'] == null).toList();
  }) || !context.mounted) { return; }
  final units = meta['units'] as List;
  final title = TextEditingController(text: row?['title'] ?? name ?? '');
  final qty = TextEditingController(text: row?['qty'] ?? '');
  final price = TextEditingController(text: row?['price'] == null ? '' : '${(num.tryParse('${row!['price']}') ?? 0).round()}');
  String? unit = (row?['unit'] as String?)?.isNotEmpty == true ? row!['unit'] as String : null;
  var group = row == null ? 'bz_other' : groupId(row['group']);
  var keep = row == null;
  final ok = await sheet<bool>(context, title: row == null ? t('Add item', 'জিনিস যোগ করুন') : t('Edit item', 'জিনিস সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Field(t('Item', 'জিনিস'), title, autofocus: row == null && name == null, hint: t('Rice', 'চাল')), gap8,
        Row(children: [Expanded(child: Field(t('How much', 'কতটুকু'), qty, hint: n('2'))), gap8, Expanded(child: Field(t('Price (৳)', 'দাম (৳)'), price, kb: TextInputType.number, hint: '380'))]),
        gap12, Tx(t('Unit', 'একক'), (ty) => ty.caption, color: c.ds.text2), gap8,
        Wrap(spacing: 8, runSpacing: 8, children: [for (final u in units) Pill(t(u['en'] as String, u['bn'] as String), selected: unit == u['bn'] || unit == u['id'], onTap: () => set(() => unit = unit == u['bn'] ? null : u['bn'] as String))]),
        gap12, Tx(t('Group', 'ভাগ'), (ty) => ty.caption, color: c.ds.text2), gap8,
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final g in groups) Pill(lx(g['name']), selected: group == g['id'], onTap: () => set(() => group = g['id'] as String)),
          if (ref.on('money.ownLists')) Pill(t('New group', 'নতুন ভাগ'), icon: LucideIcons.plus, onTap: () async {
            final id = await newCategory(c, ref, kind: 'BAZAR');
            if (id == null) return;
            final fresh = ((await ref.api.get('$catsPath?kind=BAZAR') as Map)['categories'] as List).where((x) => x['hidden'] != true && x['parentId'] == null).toList();
            set(() { groups = fresh; group = id; });
          }),
        ]),
        if (row == null) ...[gap12, Row(children: [Expanded(child: Tx(t('Remember this item for next time', 'পরের বারের জন্য মনে রাখুন'), (ty) => ty.bodyM)), Sw(keep, onChanged: (v) => set(() => keep = v))])],
        gap16,
        Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, true)),
        if (row != null) ...[gap8, Btn(t('Remove', 'সরান'), kind: BtnKind.danger, onTap: () async { Navigator.pop(c); await ref.api.delete('/r/shopping/${row['id']}'); ref.reload(['/r/shopping']); })],
      ]))));
  if (ok != true || title.text.trim().isEmpty || !context.mounted) return;
  final p = num.tryParse(price.text.trim());
  final q = qty.text.trim();
  final body = {'title': title.text.trim(), 'qty': q.isEmpty ? null : q, 'unit': unit ?? '', 'price': p, 'group': group};
  await attempt(context, () async {
    if (row != null) { await ref.api.patch('/r/shopping/${row['id']}', body); return; }
    if (keep && ref.on('money.ownLists')) {
      final amount = num.tryParse(q) ?? 1;
      // The remembered price is for one unit; the list row shows the whole amount.
      try { await ref.api.post(itemsPath, {'name': body['title'], 'unit': unit ?? '', 'price': p == null ? null : p / (amount > 0 ? amount : 1), 'categoryId': group, 'toList': true, 'qty': q.isEmpty ? '1' : q}); return; } catch (_) {/* already remembered: add the row only */}
    }
    await ref.api.post('/r/shopping', body);
  });
  ref.reload(['/r/shopping', itemsPath]);
}

/// "প্রায়ই" chips and live search under the shopping list's add bar.
class ItemSuggest extends ConsumerWidget {
  const ItemSuggest({super.key, required this.query, required this.onPicked});
  final String query;
  final VoidCallback onPicked;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.on('money.ownLists')) return const SizedBox.shrink();
    final q = query.trim();
    final d = ref.watch(getProvider(q.isEmpty ? itemsPath : '$itemsPath?q=${Uri.encodeQueryComponent(q)}')).value as Map?;
    if (d == null) return const SizedBox.shrink();
    final units = d['units'] as List;
    final list = q.isEmpty ? d['often'] as List : (d['items'] as List).take(8).toList();
    if (list.isEmpty) return const SizedBox.shrink();
    String nameOf(Map i) => i['name'] is Map ? lx(i['name']) : i['name'] as String;
    Future<void> add(Map i) async {
      if (await attempt(context, () => ref.api.post('$itemsPath/${i['id']}/list', {}))) { ref.reload(['/r/shopping', itemsPath]); onPicked(); }
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (q.isEmpty) Padding(padding: const EdgeInsets.only(bottom: 6), child: Tx(t('Often', 'প্রায়ই'), (ty) => ty.caption, color: context.ds.text2)),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final i in list) Pill('${nameOf(i as Map)}${(i['unit'] as String? ?? '').isEmpty ? '' : ' · ${unitName(units, i['unit'] as String?)}'}', icon: LucideIcons.plus, onTap: () => add(i)),
      ]),
    ]);
  }
}

/// The person's own bazar items: usual unit and price, edit or remove.
class MyItemsScreen extends ConsumerWidget {
  const MyItemsScreen({super.key});

  Future<void> edit(BuildContext context, WidgetRef ref, List units, [Map? x]) async {
    final name = TextEditingController(text: x?['name'] ?? ''), price = TextEditingController(text: x?['price'] == null ? '' : '${(x!['price'] as num).round()}');
    String? unit = (x?['unit'] as String?)?.isNotEmpty == true ? x!['unit'] as String : null;
    final act = await sheet<String>(context, title: x == null ? t('New item', 'নতুন জিনিস') : t('Edit item', 'জিনিস সম্পাদনা'), (c) => StatefulBuilder(builder: (c, set) => SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Field(t('Item', 'জিনিস'), name, autofocus: x == null, hint: t('Diapers', 'ডায়াপার')), gap8,
          Field(t('Usual price for one unit (৳)', 'এক এককের সাধারণ দাম (৳)'), price, kb: TextInputType.number, hint: '850'),
          gap12, Tx(t('Unit', 'একক'), (ty) => ty.caption, color: c.ds.text2), gap8,
          Wrap(spacing: 8, runSpacing: 8, children: [for (final u in units) Pill(t(u['en'] as String, u['bn'] as String), selected: unit == u['bn'], onTap: () => set(() => unit = unit == u['bn'] ? null : u['bn'] as String))]),
          gap16, Btn(t('Save', 'সেভ করুন'), onTap: () => Navigator.pop(c, 'save')),
          if (x != null) ...[gap8, Btn(t('Remove', 'সরান'), kind: BtnKind.danger, onTap: () => Navigator.pop(c, 'remove'))],
        ]))));
    if (act == null || !context.mounted) return;
    final body = {'name': name.text.trim(), 'unit': unit ?? '', 'price': num.tryParse(price.text.trim())};
    final ok = await attempt(context, () => act == 'remove' ? ref.api.delete('$itemsPath/${x!['id']}') : x == null ? ref.api.post(itemsPath, body) : ref.api.patch('$itemsPath/${x['id']}', body));
    if (ok) ref.reload([itemsPath]);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) => Load(itemsPath, (d) {
        final units = d['units'] as List;
        final mine = (d['items'] as List).where((i) => i['own'] == true).toList();
        return Screen(back: true, title: t('My bazar items', 'আমার বাজারের জিনিস'), bottom: [Btn(t('New item', 'নতুন জিনিস'), icon: LucideIcons.plus, onTap: () => edit(context, ref, units))], children: [
          if (mine.isEmpty) Empty(t('No items of your own yet', 'এখনো নিজের কোনো জিনিস নেই'), t('Add what you buy often, with its unit and usual price. It then shows in search and in the "Often" chips.', 'যা প্রায়ই কেনেন তা একক ও সাধারণ দামসহ যোগ করুন। এরপর এটি খোঁজায় ও "প্রায়ই" চিপে দেখাবে।'), icon: LucideIcons.shoppingBasket)
          else Box(pad: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), child: Column(children: [
            for (final i in mine) RowTile(i['name'] as String, icon: LucideIcons.shoppingBasket,
                sub: [if ((i['unit'] as String).isNotEmpty) unitName(units, i['unit'] as String), if ((i['uses'] as num) > 0) t('added ${n(i['uses'])} times', '${n(i['uses'])} বার যোগ হয়েছে')].join(' · '),
                trailText: i['price'] == null ? null : taka(i['price']), onTap: () => edit(context, ref, units, i as Map)),
          ])),
          Center(child: Tx(t('${n(d['used'])} of ${n(d['limit'])} items used', '${n(d['limit'])}টির মধ্যে ${n(d['used'])}টি জিনিস ব্যবহার হয়েছে'), (ty) => ty.caption, color: context.ds.text2)),
        ]);
      });
}
