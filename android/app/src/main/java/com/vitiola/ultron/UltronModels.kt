package com.vitiola.ultron

enum class UltronMode(val label: String) {
    WAKE_UP("ACTIVATING"),
    IDLE("ONLINE"),
    LISTENING("LISTENING"),
    THINKING("THINKING"),
    SPEAKING("SPEAKING"),
    SUCCESS("COMPLETE"),
    WARNING("ALERT"),
    ERROR("ERROR"),
    SLEEPING("SLEEPING"),
}

data class UltronAction(
    val type: String,
    val label: String? = null,
    val text: String? = null,
    val query: String? = null,
    val destination: String? = null,
    val appName: String? = null,
    val url: String? = null,
    val recipient: String? = null,
    val message: String? = null,
    val phoneNumber: String? = null,
    val timeText: String? = null,
    val setting: String? = null,
    val seconds: Int? = null,
    val hour: Int? = null,
    val minute: Int? = null,
    val enabled: Boolean? = null,
    val requiresConfirmation: Boolean = false,
)

data class BrainResponse(
    val ok: Boolean,
    val reply: String,
    val emotion: String = "neutral",
    val actions: List<UltronAction> = emptyList(),
    val errorCode: String? = null,
)

data class HealthResponse(
    val reachable: Boolean,
    val geminiConfigured: Boolean,
    val defaultModel: String = "gemini-3.5-flash-lite",
    val message: String = "",
)

data class HistoryItem(
    val userText: String,
    val assistantText: String,
    val timestamp: Long,
)

data class ReminderItem(
    val id: String,
    val text: String,
    val timeText: String,
    val createdAt: Long,
)

data class ActionExecutionResult(
    val handled: Boolean,
    val success: Boolean,
    val summary: String,
    val spokenMessage: String? = null,
    val confirmationPrompt: String? = null,
    val onConfirm: (() -> String)? = null,
)
