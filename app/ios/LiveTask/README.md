# LiveTask: the iOS Live Activity for the open item

The Swift code is here, but the Xcode target is not in `Runner.xcodeproj` yet. A target can only be added safely in Xcode
on a Mac, and this code has never been compiled. Until the target is added the iOS app builds and works as before: the app
asks iOS to start the activity, iOS finds no widget for it, and nothing shows.

## Add the target once (about ten minutes, on a Mac)

1. Open `ios/Runner.xcworkspace` in Xcode 15 or newer.
2. File → New → Target → **Widget Extension**. Product name `LiveTask`. Tick **Include Live Activity**, untick
   "Include Configuration App Intent". Embed in `Runner`. Do not activate the new scheme when asked.
3. Xcode makes a `LiveTask` folder with sample files. Delete the sample Swift files it made and add
   `LiveTaskWidget.swift` and `LiveTaskBundle.swift` from this folder to the `LiveTask` target. Use this folder's
   `Info.plist` for the target.
4. In the `LiveTask` target set the iOS deployment target to 16.2. Bundle id: `app.dayscore.dayscore.LiveTask`.
   Use the same team and signing as `Runner`.
5. In the `Runner` target → Build Phases, drag **Embed Foundation Extensions** above **Thin Binary** / the Flutter
   "Run Script" phase. Without this Xcode reports a build cycle.
6. Build on an iPhone with iOS 16.2 or newer, open Home with an item open now, lock the phone.

`NSSupportsLiveActivities` is already in `Runner/Info.plist`. The app side is `lib/core/live.dart` and the channel
`app.dayscore/live` in `Runner/AppDelegate.swift`.

## What it does and does not do

- Shows the open item with the nearest deadline, a countdown and bar drawn by the system, and the next items under it.
- The app starts and changes it while it is open or when it comes back to the front. With the app closed the card
  cannot move on to the next item by itself (that needs ActivityKit push from the server, which is not built). When
  the deadline passes the card shows the "time passed" line until the app is opened.
- The app ends it when no item is open, and iOS removes any Live Activity after 12 hours at most.

`DayTaskAttributes` is written twice (here and in `AppDelegate.swift`). Keep the two the same.
