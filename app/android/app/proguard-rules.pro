# Release builds are shrunk with R8. Libraries that build objects by reflection need their classes kept,
# otherwise the app crashes on launch (1.3.0: "Failed to create an instance of androidx.work.impl.WorkDatabase").

# Room creates each database as <Name>_Impl by reflection (used by WorkManager, pulled in by Google Mobile Ads).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class androidx.work.** { *; }
-dontwarn androidx.work.**

# WorkManager / startup initializers are named in the merged manifest.
-keep class * implements androidx.startup.Initializer { <init>(); }
