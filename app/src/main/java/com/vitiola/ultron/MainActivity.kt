package com.vitiola.ultron

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Build
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.widget.*
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.text.SimpleDateFormat
import java.util.Date
import java.util.concurrent.Executors

class MainActivity : Activity(), TextToSpeech.OnInitListener {
    private lateinit var status: TextView
    private lateinit var transcript: TextView
    private lateinit var tts: TextToSpeech
    private var recognizer: SpeechRecognizer? = null
    private val executor = Executors.newSingleThreadExecutor()
    private val prefs by lazy {
        val key = MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(this, "ultron_secure", key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        buildInterface()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 41)
        }
        if (intent?.getBooleanExtra(EXTRA_WAKE_TRIGGERED, false) == true) {
            window.decorView.postDelayed({ startListening() }, 650)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_WAKE_TRIGGERED, false)) {
            window.decorView.postDelayed({ startListening() }, 450)
        }
    }

    private fun enableWakeWord() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 42)
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 43)
            return
        }
        try {
            ContextCompat.startForegroundService(this, Intent(this, WakeWordService::class.java))
            status.text = "HEY ULTRON ACTIVATION STARTING"
            toast("Background voice activation started. Keep the ULTRON notification visible.")
        } catch (e: Exception) {
            toast("Android could not start microphone service: " + (e.message ?: "Please retry while ULTRON is open."))
        }
    }

    private fun disableWakeWord() {
        try {
            startService(Intent(this, WakeWordService::class.java).setAction(WakeWordService.ACTION_STOP))
            status.text = "BACKGROUND LISTENING STOPPED"
            toast("ULTRON has stopped background listening.")
        } catch (e: Exception) {
            toast("Could not stop voice service.")
        }
    }

    private fun buildInterface() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(28, 36, 28, 24)
            setBackgroundColor(0xFF080D18.toInt())
        }
        val scroll = ScrollView(this)
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
        val logo = TextView(this).apply {
            text = "U L T R O N"; textSize = 30f; letterSpacing = 0.22f
            setTextColor(0xFF00E5FF.toInt()); gravity = Gravity.CENTER
        }
        status = TextView(this).apply {
            text = "YOUR PERSONAL AI ASSISTANT"; textSize = 12f; letterSpacing = 0.12f
            setTextColor(0xFF91A4BD.toInt()); gravity = Gravity.CENTER
        }
        val talk = makeButton("🎙  TAP TO SPEAK") { startListening() }
        val wakeOn = makeButton("◉  ENABLE “HEY ULTRON”") { enableWakeWord() }
        val wakeOff = makeButton("Ⅱ  STOP BACKGROUND LISTENING") { disableWakeWord() }
        val settings = makeButton("⚙  AI SETTINGS") { showSettings() }
        transcript = TextView(this).apply {
            text = "Hello. I am ULTRON. Configure your Gemini API key, then ask me anything."
            textSize = 17f; setTextColor(0xFFEAF2FF.toInt()); setPadding(18, 24, 18, 24)
            setBackgroundColor(0xFF111C2E.toInt())
        }
        val note = TextView(this).apply {
            text = "Background voice activation uses Android speech recognition and a persistent microphone notification. On-device recognition is preferred when supported; availability and battery behaviour depend on your phone and speech engine. Your Gemini key is encrypted on this device."
            textSize = 12f; setTextColor(0xFF91A4BD.toInt()); setPadding(8, 22, 8, 8)
        }
        content.addView(logo, params())
        content.addView(status, params())
        content.addView(talk, params(72))
        content.addView(wakeOn, params(56))
        content.addView(wakeOff, params(52))
        content.addView(settings, params(56))
        content.addView(transcript, params())
        content.addView(note, params())
        scroll.addView(content)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun params(height: Int = -2) = LinearLayout.LayoutParams(-1, height).apply { bottomMargin = 16 }
    private fun makeButton(label: String, action: () -> Unit) = Button(this).apply {
        text = label; textSize = 15f; setTextColor(0xFF06111D.toInt())
        backgroundTintList = android.content.res.ColorStateList.valueOf(0xFF00D4E8.toInt())
        setOnClickListener { action() }
    }

    private fun startListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { toast("Speech recognition is unavailable."); return }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 41); return
        }
        recognizer?.destroy()
        recognizer = SpeechRecognizer.createSpeechRecognizer(this).also { sr ->
            sr.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) { status.text = "LISTENING…" }
                override fun onBeginningOfSpeech() { status.text = "HEARING YOU…" }
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() { status.text = "THINKING…" }
                override fun onError(error: Int) { status.text = "READY"; toast("Voice input stopped. Try again.") }
                override fun onResults(results: Bundle?) {
                    val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!words.isNullOrBlank()) askUltron(words) else status.text = "READY"
                }
                override fun onPartialResults(partialResults: Bundle?) {}
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
            }
            sr.startListening(intent)
        }
    }

    private fun askUltron(question: String) {
        transcript.text = "YOU: $question\n\nULTRON: Thinking…"
        if (handleLocalCommand(question)) return
        val apiKey = prefs.getString("gemini_key", null)
        val model = prefs.getString("gemini_model", "gemini-3.5-flash-lite") ?: "gemini-3.5-flash-lite"
        if (apiKey.isNullOrBlank()) {
            status.text = "API KEY REQUIRED"
            transcript.text = "YOU: $question\n\nULTRON: Add your Gemini API key in AI Settings."
            speak("Please add your Gemini API key in settings."); return
        }
        status.text = "ULTRON IS THINKING"
        executor.execute {
            try {
                val endpoint = URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey")
                val connection = endpoint.openConnection() as HttpURLConnection
                connection.requestMethod = "POST"; connection.connectTimeout = 20000; connection.readTimeout = 30000
                connection.doOutput = true; connection.setRequestProperty("Content-Type", "application/json")
                val systemText = "You are ULTRON, a helpful personal Android assistant. Speak naturally in the user's language, including Hindi or Hinglish. Be concise, honest about limitations, and never claim to perform phone actions you cannot perform."
                val body = JSONObject()
                    .put("system_instruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", systemText))))
                    .put("contents", JSONArray().put(JSONObject().put("role", "user").put("parts", JSONArray().put(JSONObject().put("text", question)))))
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val response = stream.bufferedReader().use { it.readText() }
                if (code !in 200..299) throw IllegalStateException("Gemini API returned HTTP $code: $response")
                val answer = JSONObject(response).getJSONArray("candidates").getJSONObject(0)
                    .getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text")
                runOnUiThread {
                    transcript.text = "YOU: $question\n\nULTRON: $answer"
                    status.text = "READY"; speak(answer)
                }
                connection.disconnect()
            } catch (e: Exception) {
                runOnUiThread {
                    transcript.text = "YOU: $question\n\nULTRON: Connection failed. Check internet, API key and model.\n\n" + (e.message ?: "Unknown error")
                    status.text = "CONNECTION ERROR"
                }
            }
        }
    }

    private fun handleLocalCommand(raw: String): Boolean {
        val q = raw.trim()
        val lower = q.lowercase(Locale.getDefault())
        fun reply(message: String) {
            transcript.text = "YOU: $q\n\nULTRON: $message"
            status.text = "READY"
            speak(message)
        }
        try {
            if (lower.contains("what time") || lower == "time" || lower.contains("current time")) {
                reply("It is " + SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date()) + "."); return true
            }
            if (lower.contains("today's date") || lower.contains("what date") || lower == "date" || lower.contains("which day")) {
                reply("Today is " + SimpleDateFormat("EEEE, d MMMM yyyy", Locale.getDefault()).format(Date()) + "."); return true
            }
            if (lower.contains("open settings") || lower == "settings") {
                startActivity(Intent(android.provider.Settings.ACTION_SETTINGS)); reply("Opening Android settings."); return true
            }
            if (lower.contains("open wifi") || lower.contains("wifi settings")) {
                startActivity(Intent(android.provider.Settings.ACTION_WIFI_SETTINGS)); reply("Opening Wi-Fi settings."); return true
            }
            if (lower.startsWith("search the web for ") || lower.startsWith("google ")) {
                val query = if (lower.startsWith("google ")) q.substringAfter("google ") else q.substringAfter(" for ")
                startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com/search?q=" + android.net.Uri.encode(query))))
                reply("Searching the web for " + query); return true
            }
            if (lower.startsWith("navigate to ") || lower.startsWith("directions to ")) {
                val place = q.substringAfter(" to ")
                startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("google.navigation:q=" + android.net.Uri.encode(place))))
                reply("Opening navigation to " + place); return true
            }
            if (lower.contains("open dialer") || lower.contains("open phone")) {
                startActivity(Intent(Intent.ACTION_DIAL)); reply("Opening the phone dialer. You choose whether to place a call."); return true
            }
            if (lower.startsWith("set a timer for ") || lower.startsWith("set timer for ")) {
                val phrase = q.substringAfter(" for ")
                val number = Regex("\\d+").find(phrase)?.value?.toIntOrNull()
                if (number != null) {
                    val minutes = if (phrase.contains("hour", true)) number * 60 else number
                    startActivity(Intent(android.provider.AlarmClock.ACTION_SET_TIMER)
                        .putExtra(android.provider.AlarmClock.EXTRA_LENGTH, minutes * 60)
                        .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, "ULTRON timer"))
                    reply("Opening timer for " + number + " " + if (phrase.contains("hour", true)) "hours." else "minutes.")
                } else reply("Please say a number, such as set a timer for 5 minutes.")
                return true
            }
            if (lower.startsWith("set an alarm for ") || lower.startsWith("set alarm for ")) {
                val match = Regex("(?i)(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?").find(q.substringAfter(" for "))
                if (match != null) {
                    var hour = match.groupValues[1].toInt()
                    val minute = match.groupValues[2].ifBlank { "0" }.toInt()
                    when (match.groupValues[3].lowercase()) { "pm" -> if (hour < 12) hour += 12; "am" -> if (hour == 12) hour = 0 }
                    startActivity(Intent(android.provider.AlarmClock.ACTION_SET_ALARM)
                        .putExtra(android.provider.AlarmClock.EXTRA_HOUR, hour)
                        .putExtra(android.provider.AlarmClock.EXTRA_MINUTES, minute)
                        .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, "ULTRON alarm"))
                    reply("Opening the alarm screen. Please confirm the alarm.")
                } else reply("Please say a time, for example set an alarm for 7 AM.")
                return true
            }
            if (lower.startsWith("remember that ") || lower.startsWith("remember ")) {
                val note = q.substringAfter("remember ").removePrefix("that ").trim()
                if (note.isNotBlank()) {
                    val notes = prefs.getStringSet("ultron_notes", emptySet())?.toMutableSet() ?: mutableSetOf()
                    notes.add(note)
                    prefs.edit().putStringSet("ultron_notes", notes).apply()
                    reply("I saved that note on this phone.")
                } else reply("Tell me what you want me to remember.")
                return true
            }
            if (lower.contains("what do you remember") || lower.contains("show my notes") || lower.contains("my saved notes")) {
                val notes = prefs.getStringSet("ultron_notes", emptySet())?.toList().orEmpty()
                reply(if (notes.isEmpty()) "You have no saved notes yet." else "Your saved notes are: " + notes.joinToString(". "))
                return true
            }
            if (lower.startsWith("text ") || lower.startsWith("send a text to ")) {
                val recipient = if (lower.startsWith("text ")) q.substringAfter("text ").substringBefore(" saying ").trim()
                    else q.substringAfter("send a text to ").substringBefore(" saying ").trim()
                val message = q.substringAfter(" saying ", "")
                val sms = Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("smsto:" + android.net.Uri.encode(recipient)))
                if (message.isNotBlank()) sms.putExtra("sms_body", message)
                startActivity(sms)
                reply("Opening your messaging app. Review and send the message yourself.")
                return true
            }
            if (lower.startsWith("open ")) {
                val appName = q.substringAfter("open ").trim()
                val app = packageManager.getInstalledApplications(0).firstOrNull {
                    packageManager.getApplicationLabel(it).toString().equals(appName, true)
                }
                if (app != null) {
                    val launch = packageManager.getLaunchIntentForPackage(app.packageName)
                    if (launch != null) { startActivity(launch); reply("Opening " + appName) }
                    else reply("I found the app, but Android does not provide a launch screen.")
                    return true
                }
            }
        } catch (e: Exception) {
            reply("I couldn't complete that action. " + (e.message ?: "Please try again.")); return true
        }
        return false
    }

    private fun showSettings() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 8, 24, 0) }
        val keyInput = EditText(this).apply {
            hint = "Gemini API key"; setSingleLine(true); inputType = 129
            setText(prefs.getString("gemini_key", ""))
        }
        val modelInput = EditText(this).apply {
            hint = "Gemini model name"; setSingleLine(true)
            setText(prefs.getString("gemini_model", "gemini-3.5-flash-lite"))
        }
        box.addView(keyInput); box.addView(modelInput)
        android.app.AlertDialog.Builder(this).setTitle("ULTRON AI Settings")
            .setMessage("Your API key is encrypted and stored only on this phone.")
            .setView(box)
            .setPositiveButton("SAVE") { _, _ ->
                prefs.edit().putString("gemini_key", keyInput.text.toString().trim())
                    .putString("gemini_model", modelInput.text.toString().trim().ifBlank { "gemini-3.5-flash-lite" }).apply()
                toast("Settings saved securely.")
            }.setNegativeButton("CANCEL", null).show()
    }

    companion object {
        const val EXTRA_WAKE_TRIGGERED = "ultron_wake_triggered"
    }

    private fun speak(text: String) { if (::tts.isInitialized) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ultron-answer") }
    override fun onInit(statusCode: Int) { if (statusCode == TextToSpeech.SUCCESS) tts.language = Locale.getDefault() }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    override fun onDestroy() {
        recognizer?.destroy()
        if (::tts.isInitialized) tts.shutdown()
        executor.shutdown()
        super.onDestroy()
    }
}