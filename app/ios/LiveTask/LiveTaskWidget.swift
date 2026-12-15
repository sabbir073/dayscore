// The Lock Screen and Dynamic Island card for the open item with the nearest deadline (PRD E.2d point 2).
// The countdown is drawn by the system (Text(timerInterval:countsDown:)), so it ticks with the app closed and offline.
import ActivityKit
import SwiftUI
import WidgetKit

/// Must stay identical to DayTaskAttributes in ios/Runner/AppDelegate.swift.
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

private let brand = Color(red: 0.36, green: 0.31, blue: 0.84)

@available(iOS 16.2, *)
private struct Countdown: View {
  let state: DayTaskAttributes.ContentState
  let stale: Bool
  var body: some View {
    if stale || state.end <= Date() {
      Text(state.lateText).font(.subheadline.weight(.semibold)).foregroundColor(.orange)
    } else {
      Text(timerInterval: state.start...state.end, countsDown: true)
        .font(.title2.weight(.bold)).monospacedDigit().multilineTextAlignment(.trailing).foregroundColor(brand)
    }
  }
}

@available(iOS 16.2, *)
private struct LockScreenCard: View {
  let context: ActivityViewContext<DayTaskAttributes>
  var body: some View {
    let s = context.state
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) {
        VStack(alignment: .leading, spacing: 2) {
          Text(s.title).font(.headline).lineLimit(2)
          if !s.sub.isEmpty { Text(s.sub).font(.caption).foregroundColor(.secondary).lineLimit(1) }
        }
        Spacer(minLength: 12)
        Countdown(state: s, stale: context.isStale).frame(maxWidth: 110, alignment: .trailing)
      }
      if !context.isStale && s.end > Date() {
        ProgressView(timerInterval: s.start...s.end, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }.tint(brand)
      }
      if !s.next.isEmpty {
        VStack(alignment: .leading, spacing: 2) {
          ForEach(s.next, id: \.self) { line in Text(line).font(.caption).foregroundColor(.secondary).lineLimit(1) }
          if s.more > 0 { Text("+\(s.more)").font(.caption2).foregroundColor(.secondary) }
        }
      }
    }
    .padding(16)
    .activityBackgroundTint(Color(.systemBackground))
    .activitySystemActionForegroundColor(brand)
  }
}

@available(iOS 16.2, *)
struct LiveTaskWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: DayTaskAttributes.self) { context in
      LockScreenCard(context: context)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { Image(systemName: "checkmark.circle").foregroundColor(brand) }
        DynamicIslandExpandedRegion(.trailing) { Countdown(state: context.state, stale: context.isStale) }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.title).font(.headline).lineLimit(1)
            if let n = context.state.next.first { Text(n).font(.caption).foregroundColor(.secondary).lineLimit(1) }
          }.frame(maxWidth: .infinity, alignment: .leading)
        }
      } compactLeading: {
        Image(systemName: "checkmark.circle").foregroundColor(brand)
      } compactTrailing: {
        if context.isStale || context.state.end <= Date() { Image(systemName: "clock.badge.exclamationmark").foregroundColor(.orange) }
        else { Text(timerInterval: context.state.start...context.state.end, countsDown: true).monospacedDigit().frame(maxWidth: 52).foregroundColor(brand) }
      } minimal: {
        Image(systemName: "checkmark.circle").foregroundColor(brand)
      }
    }
  }
}
