package com.vitiola.ultron

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/**
 * Secure HTTPS client connecting the native Android app to the ULTRON backend proxy.
 * The Gemini API key stays strictly on the server (GEMINI_API_KEY env var).
 */
object UltronBrainClient {

    private fun validateHttpsBaseUrl(raw: String): String? {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) return null
        return try {
            val uri = URI(trimmed)
            if (uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank()) {
                trimmed
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun checkHealth(rawBaseUrl: String): HealthResponse {
        val baseUrl = validateHttpsBaseUrl(rawBaseUrl)
            ?: return HealthResponse(false, false, message = "Backend URL must use HTTPS.")
        var connection: HttpURLConnection? = null
        return try {
            val url = URL("$baseUrl/api/health")
            connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10000
                readTimeout = 10000
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                return HealthResponse(false, false, message = "Server returned HTTP $code.")
            }
            val json = JSONObject(body)
            val configured = json.optBoolean("configured", false)
            val defaultModel = json.optString("defaultModel", "gemini-3.5-flash-lite")
            HealthResponse(
                reachable = true,
                geminiConfigured = configured,
                defaultModel = defaultModel,
                message = if (configured) "Server ready" else "GEMINI_API_KEY missing on server",
            )
        } catch (e: Exception) {
            HealthResponse(false, false, message = e.message ?: "Could not reach backend server.")
        } finally {
            connection?.disconnect()
        }
    }

    fun ask(
        rawBaseUrl: String,
        question: String,
        model: String,
        history: List<HistoryItem>,
    ): BrainResponse {
        val baseUrl = validateHttpsBaseUrl(rawBaseUrl)
            ?: return BrainResponse(
                ok = false,
                reply = "Backend server URL must start with https://. Update it in Settings.",
                emotion = "warning",
                errorCode = "INVALID_BACKEND_URL",
            )

        var connection: HttpURLConnection? = null
        return try {
            val url = URL("$baseUrl/api/ultron/ask")
            connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15000
                readTimeout = 30000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }

            val historyArray = JSONArray()
            history.take(6).reversed().forEach { item ->
                historyArray.put(
                    JSONObject()
                        .put("userText", item.userText.take(400))
                        .put("assistantText", item.assistantText.take(600)),
                )
            }

            val payload = JSONObject()
                .put("question", question)
                .put("model", model)
                .put("platform", "android")
                .put("history", historyArray)

            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() } ?: ""
            val json = try {
                JSONObject(body)
            } catch (_: Exception) {
                JSONObject()
            }

            if (code !in 200..299) {
                val errMsg = json.optString("error").ifBlank { "Server returned HTTP $code." }
                val errCode = json.optString("code").ifBlank { "HTTP_$code" }
                return BrainResponse(
                    ok = false,
                    reply = errMsg,
                    emotion = if (code == 503) "warning" else "error",
                    errorCode = errCode,
                )
            }

            val reply = json.optString("reply", json.optString("answer", "")).trim()
            val emotion = json.optString("emotion", "neutral")
            val actionsArray = json.optJSONArray("actions") ?: JSONArray()
            val actions = mutableListOf<UltronAction>()

            for (i in 0 until actionsArray.length()) {
                val obj = actionsArray.optJSONObject(i) ?: continue
                val type = obj.optString("type").trim()
                if (type.isBlank()) continue
                actions.add(
                    UltronAction(
                        type = type,
                        label = obj.optString("label").takeIf { it.isNotBlank() },
                        text = obj.optString("text").takeIf { it.isNotBlank() },
                        query = obj.optString("query").takeIf { it.isNotBlank() },
                        destination = obj.optString("destination").takeIf { it.isNotBlank() },
                        appName = obj.optString("appName").takeIf { it.isNotBlank() },
                        url = obj.optString("url").takeIf { it.isNotBlank() },
                        recipient = obj.optString("recipient").takeIf { it.isNotBlank() },
                        message = obj.optString("message").takeIf { it.isNotBlank() },
                        phoneNumber = obj.optString("phoneNumber").takeIf { it.isNotBlank() },
                        timeText = obj.optString("timeText").takeIf { it.isNotBlank() },
                        setting = obj.optString("setting").takeIf { it.isNotBlank() },
                        seconds = if (obj.has("seconds") && !obj.isNull("seconds")) obj.optInt("seconds") else null,
                        hour = if (obj.has("hour") && !obj.isNull("hour")) obj.optInt("hour") else null,
                        minute = if (obj.has("minute") && !obj.isNull("minute")) obj.optInt("minute") else null,
                        enabled = if (obj.has("enabled") && !obj.isNull("enabled")) obj.optBoolean("enabled") else null,
                        requiresConfirmation = obj.optBoolean("requiresConfirmation", false),
                    ),
                )
            }

            BrainResponse(
                ok = true,
                reply = reply.ifBlank { "Done." },
                emotion = emotion,
                actions = actions,
            )
        } catch (e: Exception) {
            BrainResponse(
                ok = false,
                reply = "Could not reach the ULTRON server. Check your internet connection.",
                emotion = "error",
                errorCode = "NETWORK_ERROR",
            )
        } finally {
            connection?.disconnect()
        }
    }
}
