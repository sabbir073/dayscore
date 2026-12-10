package app.dayscore.dayscore

import android.content.Intent
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Receives a text shared to DayScore (a bKash/Nagad/bank SMS from the messages app). DayScore never asks for SMS
 * permission; the text waits here until the app takes it once through the "app.dayscore/share" channel.
 */
class MainActivity : FlutterActivity() {
    private var shared: String? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        keep(intent)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "app.dayscore/share").setMethodCallHandler { call, result ->
            if (call.method == "takeText") {
                result.success(shared)
                shared = null
            } else {
                result.notImplemented()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        keep(intent)
    }

    private fun keep(i: Intent?) {
        if (i?.action == Intent.ACTION_SEND && i.type?.startsWith("text/") == true) {
            shared = i.getStringExtra(Intent.EXTRA_TEXT)?.take(1200)
            i.action = null
        }
    }
}
