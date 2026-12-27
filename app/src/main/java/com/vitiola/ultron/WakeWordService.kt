package com.vitiola.ultron

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.widget.Toast
import java.util.Locale

/**
 * Foreground voice-activation service.
 * Android's speech engine performs phrase spotting; this is not a dedicated acoustic wake-word model.
 * A notification is used for the hand-off because Android may block background activity launches.
 */
class WakeWordService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private var handingOff = false
    private val channelId = "ultron_wake_status"
    private val notificationId = 7001

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopListening()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        startForeground(notificationId, notification("Listening for “Hey ULTRON” • Tap to stop"))
        startRecognition()
        return START_STICKY
    }

    private fun startRecognition() {
        if (listening || handingOff) return
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            updateNotification("Speech recognition unavailable. Open ULTRON to retry.")
            return
        }
        listening = true
        try {
            recognizer?.destroy()
            recognizer = if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
            } else {
                SpeechRecognizer.createSpeechRecognizer(this)
            }
            recognizer?.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: android.os.Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(error: Int) { scheduleRestart() }
                override fun onResults(results: android.os.Bundle?) {
                    val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.joinToString(" ") ?: ""
                    inspectPhrase(text)
                    if (!handingOff) scheduleRestart()
                }
                override fun onPartialResults(partialResults: android.os.Bundle?) {
                    val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.joinToString(" ") ?: ""
                    inspectPhrase(text)
                }
                override fun onEvent(eventType: Int, params: android.os.Bundle?) {}
            })
            val request = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
            }
            recognizer?.startListening(request)
            updateNotification("Listening for “Hey ULTRON”")
        } catch (_: Exception) {
            scheduleRestart()
        }
    }

    private fun inspectPhrase(spoken: String) {
        val normalized = spoken.lowercase(Locale.ROOT)
            .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        val wakeDetected = normalized.contains("hey ultron") ||
            normalized.contains("hey ultra") ||
            normalized.contains("hello ultron") ||
            normalized.contains("हे अल्ट्रॉन") ||
            normalized.contains("है अल्ट्रॉन") ||
            normalized.contains("अल्ट्रॉन")
        if (!wakeDetected || handingOff) return
        handingOff = true
        listening = false
        recognizer?.cancel()
        recognizer?.destroy()
        recognizer = null
        updateNotification("ULTRON heard you • Tap notification to give a command")
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(notificationId + 1, notification("I heard you. Tap to speak to ULTRON.", true))
    }

    private fun scheduleRestart() {
        listening = false
        recognizer?.destroy()
        recognizer = null
        if (!handingOff) handler.postDelayed({ startRecognition() }, 900)
    }

    private fun stopListening() {
        handingOff = true
        listening = false
        handler.removeCallbacksAndMessages(null)
        recognizer?.cancel()
        recognizer?.destroy()
        recognizer = null
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(channelId, "ULTRON voice activation", NotificationManager.IMPORTANCE_LOW))
            manager.createNotificationChannel(NotificationChannel("ultron_wake_alert", "ULTRON wake alerts", NotificationManager.IMPORTANCE_HIGH))
        }
    }

    private fun notification(message: String, alert: Boolean = false): Notification {
        val open = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(MainActivity.EXTRA_WAKE_TRIGGERED, true)
        }
        val openPending = PendingIntent.getActivity(this, 71, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 72, Intent(this, WakeWordService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, if (alert) "ultron_wake_alert" else channelId)
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }
        return builder.setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(if (alert) "ULTRON is ready" else "ULTRON voice activation")
            .setContentText(message)
            .setContentIntent(openPending)
            .setOngoing(!alert)
            .addAction(android.R.drawable.ic_media_pause, "Stop listening", stop)
            .setAutoCancel(alert)
            .build()
    }

    private fun updateNotification(message: String) {
        getSystemService(NotificationManager::class.java).notify(notificationId, notification(message))
    }

    override fun onDestroy() {
        stopListening()
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.vitiola.ultron.STOP_WAKE"
    }
}
