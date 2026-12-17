import SwiftUI
import WidgetKit

@main
struct LiveTaskBundle: WidgetBundle {
  var body: some Widget {
    if #available(iOS 16.2, *) { LiveTaskWidget() }
  }
}
