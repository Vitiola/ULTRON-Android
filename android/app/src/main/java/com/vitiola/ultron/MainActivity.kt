package com.vitiola.ultron

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.ArrayAdapter
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : Activity(), TextToSpeech.OnInitListener {
    private lateinit var faceView: UltronFaceView
    private lateinit var statusView: TextView
    private lateinit var userLineView: TextView
    private lateinit var replyLineView: TextView
    private lateinit var micButton: Button
    private lateinit var wakeButton: Button

    private lateinit var storage: UltronStorage
    private lateinit var executor: UltronActionExecutor
    private lateinit var tts: TextToSpeech

    private var recognizer: SpeechRecognizer? = null
    private var wakeActive = false
    private val worker = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        storage = UltronStorage(this)
        executor = UltronActionExecutor(this, storage)
        tts = TextToSpeech(this, this)

        buildInterface()

        if (intent?.getBooleanExtra(EXTRA_WAKE_TRIGGERED, false) == true) {
            handler.postDelayed({ startListening() }, 700)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_WAKE_TRIGGERED, false)) {
            handler.postDelayed({ startListening() }, 450)
        }
    }

    override fun onResume() {
        super.onResume()
        faceView.startAnimation()
    }

    override fun onPause() {
        faceView.stopAnimation()
        super.onPause()
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun setMode(mode: UltronMode, customLabel: String? = null) {
        faceView.mode = mode
        statusView.text = customLabel ?: mode.label
        val color = when (mode) {
            UltronMode.LISTENING, UltronMode.THINKING, UltronMode.SUCCESS -> Color.parseColor("#22D3EE")
            UltronMode.SPEAKING, UltronMode.ERROR -> Color.parseColor("#FF2E4C")
            UltronMode.WARNING -> Color.parseColor("#FF7034")
            UltronMode.SLEEPING -> Color.parseColor("#6B7280")
            else -> Color.parseColor("#B6C0CF")
        }
        statusView.setTextColor(color)
    }

    private fun buildInterface() {
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#050608"))
        }

        // Full-screen animated Black Chrome ULTRON face
        faceView = UltronFaceView(this).apply {
            onWakeCompleted = {
                runOnUiThread {
                    if (mode == UltronMode.WAKE_UP) setMode(UltronMode.IDLE)
                }
            }
        }
        root.addView(faceView, FrameLayout.LayoutParams(-1, -1))

        // Top minimal utility bar
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(20), dp(14), dp(14), dp(10))
        }
        val brand = TextView(this).apply {
            text = "ULTRON"
            textSize = 14f
            letterSpacing = 0.28f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#EEF1F5"))
        }
        topBar.addView(brand, LinearLayout.LayoutParams(0, -2, 1f))
        topBar.addView(makeNavButton("Memory") { showMemoryDialog() })
        topBar.addView(makeNavButton("Tasks") { showTasksDialog() })
        topBar.addView(makeNavButton("History") { showHistoryDialog() })
        topBar.addView(makeNavButton("Settings") { showSettingsDialog() })

        // Bottom interaction dock
        val bottomDock = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(20), dp(16), dp(20), dp(24))
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(Color.TRANSPARENT, Color.argb(215, 3, 4, 6), Color.rgb(3, 4, 6)),
            )
        }

        statusView = TextView(this).apply {
            text = UltronMode.WAKE_UP.label
            textSize = 12f
            letterSpacing = 0.26f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#E11D38"))
        }
        userLineView = TextView(this).apply {
            text = ""
            textSize = 12f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#8B95A5"))
            maxLines = 2
        }
        replyLineView = TextView(this).apply {
            text = "Tap the microphone to speak to ULTRON."
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#EEF1F5"))
            setPadding(dp(8), dp(6), dp(8), dp(14))
            maxLines = 4
        }

        val controlsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }

        wakeButton = makeCircleButton("WAKE", "#0C0F14", "#A1AAB8", dp(54)) {
            if (wakeActive) disableWakeWord() else enableWakeWord()
        }

        micButton = makeCircleButton("SPEAK", "#1A1E27", "#FFFFFF", dp(78), strokeColor = "#E11D38") {
            startListening()
        }

        val typeButton = makeCircleButton("TYPE", "#0C0F14", "#A1AAB8", dp(54)) {
            showTypePrompt()
        }

        controlsRow.addView(wakeButton, LinearLayout.LayoutParams(dp(54), dp(54)).apply { marginEnd = dp(20) })
        controlsRow.addView(micButton, LinearLayout.LayoutParams(dp(78), dp(78)))
        controlsRow.addView(typeButton, LinearLayout.LayoutParams(dp(54), dp(54)).apply { marginStart = dp(20) })

        bottomDock.addView(statusView, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
        bottomDock.addView(userLineView, LinearLayout.LayoutParams(-1, -2))
        bottomDock.addView(replyLineView, LinearLayout.LayoutParams(-1, -2))
        bottomDock.addView(controlsRow)

        root.addView(topBar, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        root.addView(bottomDock, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))

        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            topBar.setPadding(dp(20), bars.top + dp(12), dp(14), dp(8))
            bottomDock.setPadding(dp(20), dp(16), dp(20), bars.bottom + dp(20))
            insets
        }

        setContentView(root)
    }

    private fun makeNavButton(label: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        textSize = 11f
        isAllCaps = false
        setTextColor(Color.parseColor("#A1AAB8"))
        setBackgroundColor(Color.TRANSPARENT)
        minimumWidth = 0
        minWidth = 0
        setPadding(dp(8), dp(6), dp(8), dp(6))
        setOnClickListener { onClick() }
    }

    private fun makeCircleButton(
        label: String,
        bgHex: String,
        textHex: String,
        sizePx: Int,
        strokeColor: String = "#2A3140",
        onClick: () -> Unit,
    ): Button = Button(this).apply {
        text = label
        textSize = 11f
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.parseColor(textHex))
        isAllCaps = true
        setPadding(0, 0, 0, 0)
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor(bgHex))
            setStroke(dp(2), Color.parseColor(strokeColor))
        }
        layoutParams = LinearLayout.LayoutParams(sizePx, sizePx)
        setOnClickListener { onClick() }
    }

    private fun startListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            toast("Speech recognition is unavailable on this device.")
            showTypePrompt()
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 41)
            return
        }
        if (::tts.isInitialized) tts.stop()
        recognizer?.destroy()
        recognizer = SpeechRecognizer.createSpeechRecognizer(this).also { sr ->
            sr.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    setMode(UltronMode.LISTENING)
                    replyLineView.text = "Listening…"
                }
                override fun onBeginningOfSpeech() {
                    setMode(UltronMode.LISTENING)
                }
                override fun onRmsChanged(rmsdB: Float) {
                    val normalized = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                    faceView.setAudioLevel(normalized)
                }
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {
                    faceView.setAudioLevel(0f)
                    setMode(UltronMode.THINKING)
                }
                override fun onError(error: Int) {
                    faceView.setAudioLevel(0f)
                    setMode(UltronMode.WARNING)
                    replyLineView.text = "Voice input stopped. Tap SPEAK to try again."
                    handler.postDelayed({ if (faceView.mode == UltronMode.WARNING) setMode(UltronMode.IDLE) }, 2200)
                }
                override fun onResults(results: Bundle?) {
                    faceView.setAudioLevel(0f)
                    val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!words.isNullOrBlank()) {
                        processRequest(words)
                    } else {
                        setMode(UltronMode.IDLE)
                    }
                }
                override fun onPartialResults(partialResults: Bundle?) {
                    val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!text.isNullOrBlank()) {
                        userLineView.text = text
                    }
                }
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                val lang = storage.languageTag
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE,
                    if (lang.isNotBlank()) lang else Locale.getDefault().toLanguageTag(),
                )
            }
            sr.startListening(intent)
        }
    }

    private fun processRequest(rawInput: String) {
        val question = rawInput.trim()
        if (question.isEmpty()) return

        userLineView.text = question
        replyLineView.text = "Thinking…"

        // 1. Offline local commands run instantly without needing network
        val local = executor.tryLocalCommand(question)
        if (local != null) {
            handleActionResult(question, local, null)
            return
        }

        // 2. Ask secure HTTPS Gemini backend proxy for intelligent response + structured actions
        setMode(UltronMode.THINKING)
        val backendUrl = storage.backendUrl
        val model = storage.model
        val recentHistory = storage.getHistory()

        worker.execute {
            val response = UltronBrainClient.ask(backendUrl, question, model, recentHistory)
            runOnUiThread {
                if (!response.ok) {
                    val mode = if (response.errorCode == "API_KEY_MISSING") UltronMode.WARNING else UltronMode.ERROR
                    setMode(mode)
                    replyLineView.text = response.reply
                    storage.appendHistory(question, response.reply)
                    handler.postDelayed({ if (faceView.mode == mode) setMode(UltronMode.IDLE) }, 3500)
                    return@runOnUiThread
                }

                if (response.actions.isNotEmpty()) {
                    var lastResult: ActionExecutionResult? = null
                    for (action in response.actions) {
                        val res = executor.executeAction(action)
                        lastResult = res
                        if (res.confirmationPrompt != null && res.onConfirm != null) {
                            promptConfirmation(question, res)
                            return@runOnUiThread
                        }
                    }
                    handleActionResult(question, lastResult, response.reply)
                } else {
                    storage.appendHistory(question, response.reply)
                    replyLineView.text = response.reply
                    val mode = when (response.emotion) {
                        "warning" -> UltronMode.WARNING
                        "error" -> UltronMode.ERROR
                        "success" -> UltronMode.SUCCESS
                        else -> UltronMode.IDLE
                    }
                    if (storage.ttsEnabled) {
                        speak(response.reply)
                    } else {
                        setMode(mode)
                        handler.postDelayed({ if (faceView.mode == mode) setMode(UltronMode.IDLE) }, 2200)
                    }
                }
            }
        }
    }

    private fun handleActionResult(
        question: String,
        result: ActionExecutionResult?,
        fallbackReply: String?,
    ) {
        val text = result?.spokenMessage ?: fallbackReply ?: "Done."
        val ok = result?.success ?: true
        storage.appendHistory(question, text)
        replyLineView.text = text
        setMode(if (ok) UltronMode.SUCCESS else UltronMode.WARNING)
        if (storage.ttsEnabled) {
            speak(text)
        } else {
            handler.postDelayed({ setMode(UltronMode.IDLE) }, 2000)
        }
    }

    private fun promptConfirmation(question: String, result: ActionExecutionResult) {
        setMode(UltronMode.WARNING)
        AlertDialog.Builder(this)
            .setTitle("Confirm action")
            .setMessage(result.confirmationPrompt)
            .setPositiveButton("Proceed") { _, _ ->
                val out = result.onConfirm?.invoke() ?: "Done."
                storage.appendHistory(question, out)
                replyLineView.text = out
                setMode(UltronMode.SUCCESS)
                speak(out)
            }
            .setNegativeButton("Cancel") { _, _ ->
                replyLineView.text = "Cancelled."
                setMode(UltronMode.IDLE)
            }
            .show()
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
            wakeActive = true
            wakeButton.text = "STOP"
            (wakeButton.background as? GradientDrawable)?.setStroke(dp(2), Color.parseColor("#22D3EE"))
            setMode(UltronMode.IDLE, "HEY ULTRON READY")
            toast("Background listening started.")
        } catch (e: Exception) {
            toast("Could not start wake service: ${e.message ?: "Retry while ULTRON is open."}")
        }
    }

    private fun disableWakeWord() {
        try {
            startService(Intent(this, WakeWordService::class.java).setAction(WakeWordService.ACTION_STOP))
            wakeActive = false
            wakeButton.text = "WAKE"
            (wakeButton.background as? GradientDrawable)?.setStroke(dp(2), Color.parseColor("#2A3140"))
            setMode(UltronMode.IDLE)
            toast("Background listening stopped.")
        } catch (_: Exception) {
            toast("Could not stop wake service.")
        }
    }

    private fun showTypePrompt() {
        val input = EditText(this).apply {
            hint = "Ask ULTRON or give a command…"
            setSingleLine(true)
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#8B95A5"))
        }
        AlertDialog.Builder(this)
            .setTitle("Command ULTRON")
            .setView(input)
            .setPositiveButton("Send") { _, _ ->
                val text = input.text.toString().trim()
                if (text.isNotEmpty()) processRequest(text)
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showMemoryDialog() {
        val notes = storage.getNotes()
        val message = if (notes.isEmpty()) "No notes saved yet." else notes.mapIndexed { i, n -> "${i + 1}. $n" }.joinToString("\n\n")
        val input = EditText(this).apply { hint = "Save a private note…" }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
            addView(TextView(this@MainActivity).apply {
                text = message
                textSize = 14f
                setPadding(0, 0, 0, dp(12))
            })
            addView(input)
        }
        AlertDialog.Builder(this)
            .setTitle("Memory (Encrypted)")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("Save note") { _, _ ->
                val n = input.text.toString().trim()
                if (n.isNotEmpty()) {
                    storage.addNote(n)
                    toast("Note saved securely.")
                }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun showTasksDialog() {
        val reminders = storage.getReminders()
        val body = if (reminders.isEmpty()) {
            "No reminders saved yet. Say “remind me tomorrow to …”"
        } else {
            reminders.joinToString("\n\n") { item ->
                val whenStr = if (item.timeText.isNotBlank()) " (${item.timeText})" else ""
                "• ${item.text}$whenStr"
            }
        }
        AlertDialog.Builder(this)
            .setTitle("Tasks & Reminders")
            .setMessage(body)
            .setPositiveButton("Close", null)
            .show()
    }

    private fun showHistoryDialog() {
        val items = storage.getHistory()
        val body = if (items.isEmpty()) {
            "No conversation history yet."
        } else {
            items.take(10).joinToString("\n\n") { "You: ${it.userText}\nULTRON: ${it.assistantText}" }
        }
        AlertDialog.Builder(this)
            .setTitle("History")
            .setMessage(body)
            .setPositiveButton("Close", null)
            .setNeutralButton("Clear") { _, _ ->
                storage.clearHistory()
                toast("History cleared.")
            }
            .show()
    }

    private fun showSettingsDialog() {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(4))
        }
        val urlInput = EditText(this).apply {
            hint = "HTTPS backend server URL"
            setSingleLine(true)
            setText(storage.backendUrl)
        }
        val modelInput = EditText(this).apply {
            hint = "Gemini model (e.g. gemini-3.5-flash-lite)"
            setSingleLine(true)
            setText(storage.model)
        }
        val langChoices = arrayOf("", "en-IN", "hi-IN", "en-US")
        val langLabels = arrayOf("System default", "English (India)", "Hindi (India)", "English (US)")
        val langSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, langLabels)
            val idx = langChoices.indexOf(storage.languageTag)
            if (idx >= 0) setSelection(idx)
        }
        val ttsCheck = CheckBox(this).apply {
            text = "Speak replies aloud"
            isChecked = storage.ttsEnabled
        }

        box.addView(TextView(this).apply { text = "Backend HTTPS URL (API key stays on server)"; textSize = 12f })
        box.addView(urlInput)
        box.addView(TextView(this).apply { text = "Gemini model"; textSize = 12f; setPadding(0, dp(10), 0, 0) })
        box.addView(modelInput)
        box.addView(TextView(this).apply { text = "Voice language"; textSize = 12f; setPadding(0, dp(10), 0, 0) })
        box.addView(langSpinner)
        box.addView(ttsCheck)

        AlertDialog.Builder(this)
            .setTitle("ULTRON Settings")
            .setView(box)
            .setPositiveButton("Save") { _, _ ->
                val url = urlInput.text.toString().trim()
                if (url.isNotEmpty() && !url.startsWith("https://")) {
                    toast("Backend URL must start with https://")
                } else {
                    if (url.isNotEmpty()) storage.backendUrl = url
                    storage.model = modelInput.text.toString()
                    storage.languageTag = langChoices[langSpinner.selectedItemPosition]
                    storage.ttsEnabled = ttsCheck.isChecked
                    toast("Settings saved.")
                }
            }
            .setNeutralButton("Test server") { _, _ ->
                val targetUrl = urlInput.text.toString().trim().ifBlank { storage.backendUrl }
                worker.execute {
                    val health = UltronBrainClient.checkHealth(targetUrl)
                    runOnUiThread {
                        val msg = if (health.reachable && health.geminiConfigured) {
                            "Server connected and GEMINI_API_KEY is configured."
                        } else if (health.reachable) {
                            "Server connected, but GEMINI_API_KEY is missing in server Settings > Secrets."
                        } else {
                            "Server unreachable: ${health.message}"
                        }
                        toast(msg)
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun speak(text: String) {
        if (!::tts.isInitialized || !storage.ttsEnabled) return
        val lang = storage.languageTag
        if (lang.isNotBlank()) {
            tts.language = Locale.forLanguageTag(lang)
        }
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ultron-speech")
    }

    override fun onInit(statusCode: Int) {
        if (statusCode == TextToSpeech.SUCCESS) {
            tts.language = Locale.getDefault()
            tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {
                    runOnUiThread { setMode(UltronMode.SPEAKING) }
                }
                override fun onDone(utteranceId: String?) {
                    runOnUiThread { setMode(UltronMode.IDLE) }
                }
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    runOnUiThread { setMode(UltronMode.IDLE) }
                }
            })
        }
    }

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        recognizer?.destroy()
        if (::tts.isInitialized) tts.shutdown()
        worker.shutdown()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_WAKE_TRIGGERED = "ultron_wake_triggered"
    }
}
