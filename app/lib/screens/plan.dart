import '../ui/kit.dart';

/// Plan tab root (PRD Part C.2 "My routine"): today's routine as a timeline, then the plan modules.
class PlanTabScreen extends ConsumerWidget {
  const PlanTabScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('Plan', 'প্ল্যান'), children: const []);
}
