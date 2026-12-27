package com.vitiola.ultron

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Encrypted local storage using AndroidX EncryptedSharedPreferences (AES256-GCM).
 * Notice: No Gemini API key is ever stored in or bundled with the APK.
 * All Gemini API calls run securely through the configured HTTPS backend server.
 */
class UltronStorage(context: Context) {
    private val prefs: SharedPreferences by lazy {
        val masterKey = MasterKey.Builder(context.applicationContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context.applicationContext,
            "ultron_secure_v2",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    var backendUrl: String
        get() = prefs.getString("backend_url", BuildConfig.DEFAULT_BACKEND_URL)
            ?.trim()
            ?.trimEnd('/')
            .takeUnless { it.isNullOrBlank() }
            ?: BuildConfig.DEFAULT_BACKEND_URL
        set(value) {
            prefs.edit().putString("backend_url", value.trim().trimEnd('/')).apply()
        }

    var model: String
        get() = prefs.getString("gemini_model", "gemini-3.5-flash-lite") ?: "gemini-3.5-flash-lite"
        set(value) {
            prefs.edit().putString("gemini_model", value.trim().ifBlank { "gemini-3.5-flash-lite" }).apply()
        }

    var languageTag: String
        get() = prefs.getString("voice_lang", "") ?: ""
        set(value) {
            prefs.edit().putString("voice_lang", value.trim()).apply()
        }

    var ttsEnabled: Boolean
        get() = prefs.getBoolean("tts_enabled", true)
        set(value) {
            prefs.edit().putBoolean("tts_enabled", value).apply()
        }

    fun getNotes(): List<String> {
        val raw = prefs.getString("notes_json", "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { idx -> arr.optString(idx).takeIf { it.isNotBlank() } }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun addNote(text: String) {
        val cleaned = text.trim()
        if (cleaned.isEmpty()) return
        val current = getNotes().toMutableList()
        current.add(0, cleaned)
        val arr = JSONArray()
        current.take(200).forEach { arr.put(it) }
        prefs.edit().putString("notes_json", arr.toString()).apply()
    }

    fun removeNoteAt(index: Int) {
        val current = getNotes().toMutableList()
        if (index in current.indices) {
            current.removeAt(index)
            val arr = JSONArray()
            current.forEach { arr.put(it) }
            prefs.edit().putString("notes_json", arr.toString()).apply()
        }
    }

    fun getReminders(): List<ReminderItem> {
        val raw = prefs.getString("reminders_json", "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { idx ->
                val obj = arr.optJSONObject(idx) ?: return@mapNotNull null
                val text = obj.optString("text")
                if (text.isBlank()) return@mapNotNull null
                ReminderItem(
                    id = obj.optString("id", UUID.randomUUID().toString()),
                    text = text,
                    timeText = obj.optString("timeText", ""),
                    createdAt = obj.optLong("createdAt", System.currentTimeMillis()),
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun addReminder(text: String, timeText: String = "") {
        val cleaned = text.trim()
        if (cleaned.isEmpty()) return
        val list = getReminders().toMutableList()
        list.add(
            0,
            ReminderItem(
                id = UUID.randomUUID().toString(),
                text = cleaned,
                timeText = timeText.trim(),
                createdAt = System.currentTimeMillis(),
            ),
        )
        saveReminders(list.take(100))
    }

    fun removeReminder(id: String) {
        saveReminders(getReminders().filterNot { it.id == id })
    }

    private fun saveReminders(items: List<ReminderItem>) {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject()
                    .put("id", item.id)
                    .put("text", item.text)
                    .put("timeText", item.timeText)
                    .put("createdAt", item.createdAt),
            )
        }
        prefs.edit().putString("reminders_json", arr.toString()).apply()
    }

    fun getHistory(): List<HistoryItem> {
        val raw = prefs.getString("history_json", "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { idx ->
                val obj = arr.optJSONObject(idx) ?: return@mapNotNull null
                val u = obj.optString("userText")
                val a = obj.optString("assistantText")
                if (u.isBlank() && a.isBlank()) return@mapNotNull null
                HistoryItem(u, a, obj.optLong("timestamp", System.currentTimeMillis()))
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun appendHistory(userText: String, assistantText: String) {
        val items = getHistory().toMutableList()
        items.add(0, HistoryItem(userText, assistantText, System.currentTimeMillis()))
        val arr = JSONArray()
        items.take(30).forEach { item ->
            arr.put(
                JSONObject()
                    .put("userText", item.userText)
                    .put("assistantText", item.assistantText)
                    .put("timestamp", item.timestamp),
            )
        }
        prefs.edit().putString("history_json", arr.toString()).apply()
    }

    fun clearHistory() {
        prefs.edit().putString("history_json", "[]").apply()
    }
}
