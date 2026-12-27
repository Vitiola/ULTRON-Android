package com.vitiola.ultron

import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.provider.AlarmClock
import android.provider.Settings
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Real Android intent and system capability executor.
 * Never claims an action succeeded unless the Android API or Activity launch succeeded.
 * Sensitive actions (calls, SMS) require explicit user confirmation.
 */
class UltronActionExecutor(
    private val context: Context,
    private val storage: UltronStorage,
) {

    fun tryLocalCommand(raw: String): ActionExecutionResult? {
        val q = raw.trim()
        val lower = q.lowercase(Locale.getDefault())

        if (lower.contains("what time") || lower == "time" || lower.contains("current time")) {
            val formatted = SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date())
            return ActionExecutionResult(true, true, "Checked time", "It is $formatted.")
        }

        if (
            lower.contains("today's date") ||
            lower.contains("what date") ||
            lower == "date" ||
            lower.contains("which day")
        ) {
            val formatted = SimpleDateFormat("EEEE, d MMMM yyyy", Locale.getDefault()).format(Date())
            return ActionExecutionResult(true, true, "Checked date", "Today is $formatted.")
        }

        if (lower.contains("flashlight on") || lower.contains("turn on the flashlight") || lower.contains("torch on")) {
            return executeAction(UltronAction(type = "toggle_flashlight", enabled = true))
        }
        if (lower.contains("flashlight off") || lower.contains("turn off the flashlight") || lower.contains("torch off")) {
            return executeAction(UltronAction(type = "toggle_flashlight", enabled = false))
        }

        if (lower.startsWith("remember that ") || lower.startsWith("remember ")) {
            val note = q.substringAfter("remember ", "").removePrefix("that ").trim()
            if (note.isNotBlank()) {
                return executeAction(UltronAction(type = "save_note", text = note))
            }
        }

        if (lower.contains("what do you remember") || lower.contains("show my notes") || lower.contains("my saved notes")) {
            return executeAction(UltronAction(type = "recall_notes"))
        }

        if (lower == "wifi settings" || lower == "open wifi") {
            return executeAction(UltronAction(type = "open_settings", setting = "wifi"))
        }
        if (lower == "settings" || lower == "open settings") {
            return executeAction(UltronAction(type = "open_settings", setting = "general"))
        }

        return null
    }

    fun executeAction(action: UltronAction): ActionExecutionResult {
        return try {
            when (action.type) {
                "get_time" -> {
                    val t = SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date())
                    ActionExecutionResult(true, true, "Checked time", "It is $t.")
                }

                "get_date" -> {
                    val d = SimpleDateFormat("EEEE, d MMMM yyyy", Locale.getDefault()).format(Date())
                    ActionExecutionResult(true, true, "Checked date", "Today is $d.")
                }

                "save_note" -> {
                    val text = action.text?.trim().orEmpty()
                    if (text.isEmpty()) {
                        ActionExecutionResult(true, false, "Missing note text", "Tell me what you want to save.")
                    } else {
                        storage.addNote(text)
                        ActionExecutionResult(true, true, "Saved note", "I saved that note securely on this phone.")
                    }
                }

                "recall_notes" -> {
                    val notes = storage.getNotes()
                    val reply = if (notes.isEmpty()) {
                        "You have no saved notes yet."
                    } else {
                        "Your saved notes are: ${notes.joinToString(". ")}"
                    }
                    ActionExecutionResult(true, true, "Read notes", reply)
                }

                "set_reminder" -> {
                    val text = action.text?.trim().orEmpty()
                    if (text.isEmpty()) {
                        ActionExecutionResult(true, false, "Missing reminder text", "What should I remind you about?")
                    } else {
                        storage.addReminder(text, action.timeText.orEmpty())
                        val suffix = if (!action.timeText.isNullOrBlank()) " for ${action.timeText}" else ""
                        ActionExecutionResult(true, true, "Saved reminder", "Reminder saved$suffix.")
                    }
                }

                "set_timer" -> {
                    val secs = action.seconds ?: 0
                    if (secs <= 0) {
                        ActionExecutionResult(true, false, "Invalid timer", "Please specify a valid timer duration.")
                    } else {
                        val intent = Intent(AlarmClock.ACTION_SET_TIMER)
                            .putExtra(AlarmClock.EXTRA_LENGTH, secs)
                            .putExtra(AlarmClock.EXTRA_MESSAGE, action.label ?: "ULTRON timer")
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                        ActionExecutionResult(true, true, "Timer launched", "Opening timer.")
                    }
                }

                "set_alarm" -> {
                    val hour = action.hour
                    val minute = action.minute ?: 0
                    if (hour == null || hour !in 0..23 || minute !in 0..59) {
                        ActionExecutionResult(true, false, "Invalid alarm time", "Please specify a valid alarm time.")
                    } else {
                        val intent = Intent(AlarmClock.ACTION_SET_ALARM)
                            .putExtra(AlarmClock.EXTRA_HOUR, hour)
                            .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                            .putExtra(AlarmClock.EXTRA_MESSAGE, action.label ?: "ULTRON alarm")
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                        ActionExecutionResult(true, true, "Alarm screen opened", "Opening the alarm screen for you to confirm.")
                    }
                }

                "web_search" -> {
                    val query = action.query?.trim().orEmpty()
                    if (query.isEmpty()) {
                        ActionExecutionResult(true, false, "Missing query", "What should I search for?")
                    } else {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("https://www.google.com/search?q=" + Uri.encode(query)),
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                        ActionExecutionResult(true, true, "Opened search", "Searching for $query.")
                    }
                }

                "maps_navigation" -> {
                    val dest = action.destination?.trim().orEmpty()
                    if (dest.isEmpty()) {
                        ActionExecutionResult(true, false, "Missing destination", "Where would you like to navigate?")
                    } else {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("google.navigation:q=" + Uri.encode(dest)),
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                        ActionExecutionResult(true, true, "Opened Maps", "Opening Google Maps directions to $dest.")
                    }
                }

                "open_url" -> {
                    val url = action.url?.trim().orEmpty()
                    val parsed = Uri.parse(url)
                    val scheme = parsed.scheme?.lowercase(Locale.ROOT)
                    if (scheme != "https" && scheme != "http") {
                        ActionExecutionResult(true, false, "Blocked unsafe URL", "Only secure web links can be opened.")
                    } else {
                        val intent = Intent(Intent.ACTION_VIEW, parsed).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                        ActionExecutionResult(true, true, "Opened link", "Opening the requested link.")
                    }
                }

                "open_app" -> {
                    val appName = action.appName?.trim().orEmpty()
                    if (appName.isEmpty()) {
                        ActionExecutionResult(true, false, "Missing app name", "Which app should I open?")
                    } else {
                        launchAppByName(appName)
                    }
                }

                "open_settings" -> {
                    val actionStr = if (action.setting == "wifi") {
                        Settings.ACTION_WIFI_SETTINGS
                    } else {
                        Settings.ACTION_SETTINGS
                    }
                    context.startActivity(Intent(actionStr).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    ActionExecutionResult(
                        true,
                        true,
                        "Opened settings",
                        if (action.setting == "wifi") "Opening Wi-Fi settings." else "Opening Android settings.",
                    )
                }

                "toggle_flashlight" -> {
                    val enable = action.enabled ?: true
                    toggleFlashlight(enable)
                }

                "open_dialer" -> {
                    val clean = action.phoneNumber.orEmpty().filter { it.isDigit() || it in "+*#" }
                    val uri = if (clean.isNotEmpty()) Uri.parse("tel:$clean") else Uri.parse("tel:")
                    ActionExecutionResult(
                        handled = true,
                        success = true,
                        summary = "Confirmation required",
                        confirmationPrompt = if (clean.isNotEmpty()) {
                            "Open the phone dialer with $clean? ULTRON will never place the call automatically."
                        } else {
                            "Open the phone dialer?"
                        },
                        onConfirm = {
                            context.startActivity(Intent(Intent.ACTION_DIAL, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                            "Opened phone dialer. You choose whether to call."
                        },
                    )
                }

                "draft_sms" -> {
                    val recipient = action.recipient.orEmpty().trim()
                    val msg = action.message.orEmpty().trim()
                    ActionExecutionResult(
                        handled = true,
                        success = true,
                        summary = "Confirmation required",
                        confirmationPrompt = "Open SMS draft${if (recipient.isNotEmpty()) " to $recipient" else ""}? Review and send it yourself.",
                        onConfirm = {
                            val sms = Intent(
                                Intent.ACTION_SENDTO,
                                Uri.parse("smsto:" + Uri.encode(recipient)),
                            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            if (msg.isNotEmpty()) sms.putExtra("sms_body", msg)
                            context.startActivity(sms)
                            "Opened SMS draft. Review and send the message yourself."
                        },
                    )
                }

                else -> ActionExecutionResult(false, false, "Unsupported action")
            }
        } catch (e: Exception) {
            ActionExecutionResult(
                handled = true,
                success = false,
                summary = "Action failed",
                spokenMessage = "I couldn't complete that action. ${e.message ?: "Required app or permission unavailable."}",
            )
        }
    }

    private fun launchAppByName(appName: String): ActionExecutionResult {
        val pm = context.packageManager
        val apps = pm.getInstalledApplications(0)
        val match = apps.firstOrNull {
            pm.getApplicationLabel(it).toString().equals(appName, ignoreCase = true)
        } ?: apps.firstOrNull {
            pm.getApplicationLabel(it).toString().contains(appName, ignoreCase = true)
        }

        if (match == null) {
            return ActionExecutionResult(
                true,
                false,
                "App not found",
                "I could not find $appName installed on this device.",
            )
        }

        val launch = pm.getLaunchIntentForPackage(match.packageName)
            ?: return ActionExecutionResult(
                true,
                false,
                "No launch screen",
                "I found $appName, but Android does not provide a launch screen for it.",
            )

        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launch)
        val label = pm.getApplicationLabel(match).toString()
        return ActionExecutionResult(true, true, "Launched $label", "Opening $label.")
    }

    private fun toggleFlashlight(enable: Boolean): ActionExecutionResult {
        val manager = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
            ?: return ActionExecutionResult(true, false, "Flashlight unavailable", "Camera service is unavailable.")
        val torchId = manager.cameraIdList.firstOrNull { id ->
            val chars = manager.getCameraCharacteristics(id)
            chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        } ?: return ActionExecutionResult(
            true,
            false,
            "No flash hardware",
            "This device does not report a controllable flashlight.",
        )

        manager.setTorchMode(torchId, enable)
        return ActionExecutionResult(
            true,
            true,
            if (enable) "Flashlight on" else "Flashlight off",
            if (enable) "Flashlight turned on." else "Flashlight turned off.",
        )
    }
}
