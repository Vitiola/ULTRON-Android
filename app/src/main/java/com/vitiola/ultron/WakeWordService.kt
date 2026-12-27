package com.vitiola.ultron

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder

/** Safe placeholder: continuous microphone capture is not enabled until wake-word integration is tested. */
class WakeWordService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val channelId = "ultron_wake_status"
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(NotificationChannel(channelId, "ULTRON voice status", NotificationManager.IMPORTANCE_LOW))
        }
        val notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId).setContentTitle("ULTRON")
                .setContentText("Wake-word listening is not enabled in this build.")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now).build()
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this).setContentTitle("ULTRON").setContentText("Voice service")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now).build()
        }
        startForeground(7001, notification)
        stopSelf()
        return START_NOT_STICKY
    }
}