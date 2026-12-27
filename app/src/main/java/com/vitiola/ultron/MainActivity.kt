package com.vitiola.ultron

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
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
        val settings = makeButton("⚙  AI SETTINGS") { showSettings() }
        transcript = TextView(this).apply {
            text = "Hello. I am ULTRON. Configure your Gemini API key, then ask me anything."
            textSize = 17f; setTextColor(0xFFEAF2FF.toInt()); setPadding(18, 24, 18, 24)
            setBackgroundColor(0xFF111C2E.toInt())
        }
        val note = TextView(this).apply {
            text = "Speech recognition uses Android speech services. Your Gemini key is encrypted on this device."
            textSize = 12f; setTextColor(0xFF91A4BD.toInt()); setPadding(8, 22, 8, 8)
        }
        content.addView(logo, params())
        content.addView(status, params())
        content.addView(talk, params(72))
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
        val apiKey = prefs.getString("gemini_key", null)
        val model = prefs.getString("gemini_model", "gemini-2.5-flash-lite") ?: "gemini-2.5-flash-lite"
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

    private fun showSettings() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 8, 24, 0) }
        val keyInput = EditText(this).apply {
            hint = "Gemini API key"; setSingleLine(true); inputType = 129
            setText(prefs.getString("gemini_key", ""))
        }
        val modelInput = EditText(this).apply {
            hint = "Gemini model name"; setSingleLine(true)
            setText(prefs.getString("gemini_model", "gemini-2.5-flash-lite"))
        }
        box.addView(keyInput); box.addView(modelInput)
        android.app.AlertDialog.Builder(this).setTitle("ULTRON AI Settings")
            .setMessage("Your API key is encrypted and stored only on this phone.")
            .setView(box)
            .setPositiveButton("SAVE") { _, _ ->
                prefs.edit().putString("gemini_key", keyInput.text.toString().trim())
                    .putString("gemini_model", modelInput.text.toString().trim().ifBlank { "gemini-2.5-flash-lite" }).apply()
                toast("Settings saved securely.")
            }.setNegativeButton("CANCEL", null).show()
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