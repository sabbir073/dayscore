# Release builds are shrunk with R8. Libraries that build objects by reflection need their classes kept,
# otherwise the app crashes on launch (1.3.0: "Failed to create an instance of androidx.work.impl.WorkDatabase").

# Room creates each database as <Name>_Impl by reflection (used by WorkManager, pulled in by Google Mobile Ads).
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class androidx.work.** { *; }
-dontwarn androidx.work.**

# WorkManager / startup initializers are named in the merged manifest.
-keep class * implements androidx.startup.Initializer { <init>(); }

# Phase 4: prayer alerts keep their schedule as JSON through Gson (flutter_local_notifications)
-keep class com.dexterous.** { *; }
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keepattributes Signature
# Home-screen widgets are named in the manifest
-keep class app.dayscore.dayscore.ScoreWidget
-keep class app.dayscore.dayscore.StepsWidget
-keep class es.antonborri.home_widget.** { *; }
# Health Connect
-keep class androidx.health.** { *; }
-dontwarn androidx.health.**

# Medicine photo (ML Kit text recognition): only the Latin reader is bundled. The plugin also names the Chinese,
# Devanagari, Japanese and Korean readers, which are not in the app, so R8 must not stop on them.
-dontwarn com.google.mlkit.vision.text.chinese.**
-dontwarn com.google.mlkit.vision.text.devanagari.**
-dontwarn com.google.mlkit.vision.text.japanese.**
-dontwarn com.google.mlkit.vision.text.korean.**
