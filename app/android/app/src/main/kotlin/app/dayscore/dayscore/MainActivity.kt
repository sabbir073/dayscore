package app.dayscore.dayscore

import android.content.Intent
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/**
 * Receives a text shared to DayScore (a bKash/Nagad/bank SMS from the messages app). DayScore never asks for SMS
 * permission; the text waits here until the app takes it once through the "app.dayscore/share" channel.
 *
 * FlutterFragmentActivity (not FlutterActivity) so the Health Connect permission screen can open on every Android version.
 * "app.dayscore/referrer" returns the Play install referrer once (Phase 4 21.16: an invite link's code applies itself).
 */
class MainActivity : FlutterFragmentActivity() {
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
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "app.dayscore/referrer").setMethodCallHandler { call, result ->
            if (call.method != "get") { result.notImplemented(); return@setMethodCallHandler }
            var done = false
            val client = InstallReferrerClient.newBuilder(this).build()
            try {
                client.startConnection(object : InstallReferrerStateListener {
                    override fun onInstallReferrerSetupFinished(code: Int) {
                        if (done) return
                        done = true
                        val ref = if (code == InstallReferrerClient.InstallReferrerResponse.OK) try { client.installReferrer.installReferrer } catch (e: Exception) { null } else null
                        runOnUiThread { result.success(ref) }
                        try { client.endConnection() } catch (_: Exception) {}
                    }
                    override fun onInstallReferrerServiceDisconnected() {
                        if (done) return
                        done = true
                        runOnUiThread { result.success(null) }
                    }
                })
            } catch (e: Exception) {
                if (!done) { done = true; result.success(null) }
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
