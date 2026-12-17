import Flutter
import HealthKit
import UIKit
#if canImport(ActivityKit)
import ActivityKit

/// The Lock Screen card for the most urgent open item of the day (PRD E.2d point 2).
/// The same struct is repeated in ios/LiveTask/LiveTaskWidget.swift: ActivityKit matches the two by name and shape,
/// so a change here must be made there too.
struct DayTaskAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var title: String
    var sub: String
    var start: Date
    var end: Date
    var next: [String]
    var more: Int
    var lateText: String
  }
  var day: String
}

@available(iOS 16.2, *)
enum DayTaskLive {
  /// Starts the card, or changes the one that is showing. Returns false when the person switched Live Activities off.
  static func sync(_ a: [String: Any]) async -> Bool {
    guard ActivityAuthorizationInfo().areActivitiesEnabled,
          let title = a["title"] as? String, let startMs = a["start"] as? NSNumber, let endMs = a["end"] as? NSNumber else { return false }
    let end = Date(timeIntervalSince1970: endMs.doubleValue / 1000)
    guard end > Date() else { await self.end(); return true }
    let start = min(Date(timeIntervalSince1970: startMs.doubleValue / 1000), end.addingTimeInterval(-1))
    let state = DayTaskAttributes.ContentState(
      title: title, sub: a["sub"] as? String ?? "", start: start, end: end,
      next: Array((a["next"] as? [String] ?? []).prefix(3)), more: (a["more"] as? NSNumber)?.intValue ?? 0, lateText: a["lateText"] as? String ?? "")
    let content = ActivityContent(state: state, staleDate: end)
    let day = a["day"] as? String ?? ""
    var kept = false
    for act in Activity<DayTaskAttributes>.activities {
      if !kept && act.attributes.day == day && act.activityState == .active { await act.update(content); kept = true }
      else { await act.end(nil, dismissalPolicy: .immediate) }
    }
    if kept { return true }
    do { _ = try Activity.request(attributes: DayTaskAttributes(day: day), content: content, pushType: nil); return true } catch { return false }
  }

  static func end() async {
    for act in Activity<DayTaskAttributes>.activities { await act.end(nil, dismissalPolicy: .immediate) }
  }
}
#endif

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

    // Live Activity for the open item with the nearest deadline. Older iPhones answer false and keep the ordinary reminders.
    FlutterMethodChannel(name: "app.dayscore/live", binaryMessenger: messenger).setMethodCallHandler { call, result in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        switch call.method {
        case "sync":
          let args = call.arguments as? [String: Any] ?? [:]
          Task { let ok = await DayTaskLive.sync(args); DispatchQueue.main.async { result(ok) } }
        case "end":
          Task { await DayTaskLive.end(); DispatchQueue.main.async { result(true) } }
        default:
          result(FlutterMethodNotImplemented)
        }
        return
      }
      #endif
      result(false)
    }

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
