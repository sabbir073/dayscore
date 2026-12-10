import Flutter
import HealthKit
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private let health = HKHealthStore()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    guard let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "DayScoreNative") else { return }
    let messenger = registrar.messenger()

    // Apple Health (Phase 3 M36): read-only steps per day and nights of sleep.
    FlutterMethodChannel(name: "app.dayscore/health", binaryMessenger: messenger).setMethodCallHandler { [weak self] call, result in
      guard let self = self else { return }
      let args = call.arguments as? [String: Any] ?? [:]
      let days = max(1, min(30, args["days"] as? Int ?? 7))
      guard HKHealthStore.isHealthDataAvailable(),
            let stepType = HKObjectType.quantityType(forIdentifier: .stepCount),
            let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else {
        result(nil)
        return
      }
      switch call.method {
      case "authorize":
        self.health.requestAuthorization(toShare: nil, read: [stepType, sleepType]) { ok, _ in
          DispatchQueue.main.async { result(ok) }
        }
      case "steps":
        let cal = Calendar.current
        let end = Date()
        let start = cal.startOfDay(for: cal.date(byAdding: .day, value: -(days - 1), to: end)!)
        let q = HKStatisticsCollectionQuery(quantityType: stepType, quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end),
                                            options: .cumulativeSum, anchorDate: start, intervalComponents: DateComponents(day: 1))
        q.initialResultsHandler = { _, stats, _ in
          var out: [[String: Any]] = []
          stats?.enumerateStatistics(from: start, to: end) { s, _ in
            let n = s.sumQuantity()?.doubleValue(for: HKUnit.count()) ?? 0
            out.append(["date": AppDelegate.day(s.startDate), "steps": Int(n)])
          }
          DispatchQueue.main.async { result(out) }
        }
        self.health.execute(q)
      case "sleep":
        let start = Calendar.current.date(byAdding: .day, value: -days, to: Date())!
        let q = HKSampleQuery(sampleType: sleepType, predicate: HKQuery.predicateForSamples(withStart: start, end: Date()), limit: HKObjectQueryNoLimit,
                              sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, samples, _ in
          // one night per wake-up day: earliest asleep start to latest asleep end
          var nights: [String: (Date, Date)] = [:]
          for case let s as HKCategorySample in samples ?? [] {
            if s.value == HKCategoryValueSleepAnalysis.inBed.rawValue || s.value == HKCategoryValueSleepAnalysis.awake.rawValue { continue }
            let key = AppDelegate.day(s.endDate)
            let cur = nights[key]
            nights[key] = (min(cur?.0 ?? s.startDate, s.startDate), max(cur?.1 ?? s.endDate, s.endDate))
          }
          let f = DateFormatter()
          f.dateFormat = "HH:mm"
          let out = nights.map { ["date": $0.key, "bedTime": f.string(from: $0.value.0), "wakeTime": f.string(from: $0.value.1)] }
          DispatchQueue.main.async { result(out) }
        }
        self.health.execute(q)
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  static func day(_ d: Date) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: d)
  }
}
