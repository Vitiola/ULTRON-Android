package com.vitiola.ultron

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.view.Choreographer
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/**
 * Hardware-accelerated procedural Black Chrome ULTRON animated character view.
 * Renders symmetrical multi-plate metallic facial geometry, sweeping reflections,
 * articulated eyelids for natural blinking, gaze tracking, brow expressions,
 * visor scan sweep, and real-time audio-reactive jaw and vocal equalizer bars.
 */
class UltronFaceView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs), Choreographer.FrameCallback {

    var mode: UltronMode = UltronMode.WAKE_UP
        set(value) {
            if (field != value) {
                if (value == UltronMode.WAKE_UP) wakeProgress = 0f
                field = value
            }
        }

    var onWakeCompleted: (() -> Unit)? = null

    @Volatile
    private var audioLevel: Float = 0f

    private var running = false
    private var lastFrameNanos = 0L
    private var elapsed = 0f
    private var wakeProgress = 0f

    // Pointer gaze targets (-1..1)
    private var gazeTargetX = 0f
    private var gazeTargetY = 0f
    private var curGazeX = 0f
    private var curGazeY = 0f

    // Natural varied blinking scheduler
    private var nextBlinkIn = 2.4f + Random.nextFloat() * 2.5f
    private var blinkTimer = 0f
    private val blinkDuration = 0.16f
    private var doubleBlinkPending = false

    // Smoothed animation channels
    private var curOpen = 0.05f
    private var curJaw = 0f
    private var curBrowTilt = 0.08f
    private var curGlow = 0.1f
    private var curBreath = 0f
    private var curAudio = 0f
    private var curScanAlpha = 0f

    // Reusable paints & paths (zero GC in draw loop)
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val path = Path()
    private val rect = RectF()

    fun setAudioLevel(level: Float) {
        audioLevel = level.coerceIn(0f, 1f)
    }

    fun startAnimation() {
        if (!running) {
            running = true
            lastFrameNanos = 0L
            Choreographer.getInstance().postFrameCallback(this)
        }
    }

    fun stopAnimation() {
        if (running) {
            running = false
            Choreographer.getInstance().removeFrameCallback(this)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        startAnimation()
    }

    override fun onDetachedFromWindow() {
        stopAnimation()
        super.onDetachedFromWindow()
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (width > 0 && height > 0) {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                    gazeTargetX = ((event.x / width) * 2f - 1f).coerceIn(-1f, 1f)
                    gazeTargetY = ((event.y / height) * 2f - 1f).coerceIn(-1f, 1f)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    gazeTargetX = 0f
                    gazeTargetY = 0f
                }
            }
        }
        return super.onTouchEvent(event)
    }

    override fun doFrame(frameTimeNanos: Long) {
        if (!running) return
        val dt = if (lastFrameNanos == 0L) 0.016f
        else ((frameTimeNanos - lastFrameNanos) / 1_000_000_000f).coerceIn(0.001f, 0.05f)
        lastFrameNanos = frameTimeNanos
        elapsed += dt

        step(dt)
        invalidate()
        Choreographer.getInstance().postFrameCallback(this)
    }

    private fun damp(cur: Float, target: Float, rate: Float, dt: Float): Float {
        return cur + (target - cur) * (1f - kotlin.math.exp(-rate * dt))
    }

    private fun step(dt: Float) {
        if (mode == UltronMode.WAKE_UP) {
            wakeProgress = (wakeProgress + dt / 2.2f).coerceAtMost(1f)
            if (wakeProgress >= 1f) {
                onWakeCompleted?.invoke()
            }
        } else {
            wakeProgress = (wakeProgress + dt * 1.4f).coerceAtMost(1f)
        }

        curAudio = damp(curAudio, audioLevel, 14f, dt)
        curBreath = sin(elapsed * if (mode == UltronMode.SLEEPING) 0.9f else 1.5f)
        curGazeX = damp(curGazeX, gazeTargetX, 6f, dt)
        curGazeY = damp(curGazeY, gazeTargetY, 6f, dt)

        // Varied natural blinking
        var blinkClose = 0f
        if (mode != UltronMode.SLEEPING) {
            nextBlinkIn -= dt
            if (nextBlinkIn <= 0f && blinkTimer <= 0f) {
                blinkTimer = blinkDuration
                if (!doubleBlinkPending && Random.nextFloat() < 0.16f) {
                    doubleBlinkPending = true
                } else {
                    doubleBlinkPending = false
                    val mul = if (mode == UltronMode.SPEAKING) 0.8f else 1f
                    nextBlinkIn = (2.4f + Random.nextFloat() * 3.4f) * mul
                }
            }
            if (blinkTimer > 0f) {
                blinkTimer -= dt
                val p = 1f - max(0f, blinkTimer) / blinkDuration
                blinkClose = sin(p * Math.PI.toFloat())
                if (blinkTimer <= 0f && doubleBlinkPending) {
                    nextBlinkIn = 0.12f
                }
            }
        }

        val targetOpen = when (mode) {
            UltronMode.WAKE_UP -> wakeProgress * (1f - blinkClose)
            UltronMode.SLEEPING -> 0.06f
            UltronMode.THINKING -> 0.68f * (1f - blinkClose)
            UltronMode.WARNING, UltronMode.ERROR -> 0.78f * (1f - blinkClose)
            else -> 1f * (1f - blinkClose)
        }
        curOpen = damp(curOpen, targetOpen, 20f, dt)

        val targetBrowTilt = when (mode) {
            UltronMode.LISTENING -> -0.10f
            UltronMode.SUCCESS -> -0.16f
            UltronMode.THINKING -> 0.24f
            UltronMode.WARNING, UltronMode.ERROR -> 0.34f
            else -> 0.10f
        }
        curBrowTilt = damp(curBrowTilt, targetBrowTilt, 7f, dt)

        val targetJaw = when (mode) {
            UltronMode.SPEAKING -> {
                val cadence = 0.36f + 0.34f * sin(elapsed * 13.5f) + 0.22f * cos(elapsed * 8.2f)
                ((cadence * 0.75f + curAudio * 0.55f)).coerceIn(0.08f, 1f)
            }
            UltronMode.LISTENING -> curAudio * 0.22f
            else -> max(0f, curBreath) * 0.04f
        }
        curJaw = damp(curJaw, targetJaw, 18f, dt)

        val targetGlow = when (mode) {
            UltronMode.WAKE_UP -> wakeProgress
            UltronMode.SLEEPING -> 0.16f
            UltronMode.SPEAKING -> 1.0f + curJaw * 0.22f
            UltronMode.LISTENING -> 0.95f + curAudio * 0.35f
            else -> 0.85f + sin(elapsed * 1.8f) * 0.08f
        }
        curGlow = damp(curGlow, targetGlow, 8f, dt)

        val targetScan = if (mode == UltronMode.THINKING) 0.65f else 0f
        curScanAlpha = damp(curScanAlpha, targetScan, 7f, dt)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        val cx = w * 0.5f
        val unit = min(w, h * 0.88f) * 0.36f
        val headCy = h * 0.43f + curBreath * unit * 0.025f

        val eyeAccent = when (mode) {
            UltronMode.WARNING -> Color.rgb(255, 90, 31)
            UltronMode.ERROR -> Color.rgb(220, 14, 38)
            UltronMode.SLEEPING -> Color.rgb(72, 14, 24)
            else -> Color.rgb(255, 28, 56)
        }
        val intelAccent = when (mode) {
            UltronMode.LISTENING, UltronMode.THINKING, UltronMode.SUCCESS -> Color.rgb(34, 211, 238)
            UltronMode.WARNING -> Color.rgb(255, 112, 52)
            else -> eyeAccent
        }

        // Background radial obsidian vignette
        paint.shader = RadialGradient(
            cx,
            headCy,
            unit * 3.1f,
            intArrayOf(
                Color.argb((42 * curGlow).toInt().coerceIn(8, 54), Color.red(intelAccent), Color.green(intelAccent), Color.blue(intelAccent)),
                Color.rgb(12, 15, 22),
                Color.rgb(4, 5, 8),
            ),
            floatArrayOf(0f, 0.48f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, paint)
        paint.shader = null

        // Subtle reactive orbital intelligence halo
        val haloRadius = unit * (1.58f + curAudio * 0.14f + curBreath * 0.02f)
        strokePaint.color = Color.argb((48 * curGlow + curAudio * 60).toInt().coerceIn(10, 130), Color.red(intelAccent), Color.green(intelAccent), Color.blue(intelAccent))
        strokePaint.strokeWidth = unit * 0.016f
        canvas.drawCircle(cx, headCy, haloRadius, strokePaint)

        // Subtle head sway + pointer gaze parallax
        val swayX = sin(elapsed * 0.42f) * unit * 0.025f + curGazeX * unit * 0.09f
        val swayY = cos(elapsed * 0.35f) * unit * 0.018f + curGazeY * unit * 0.06f

        canvas.save()
        canvas.translate(swayX * 0.35f, 0f)

        // Neck & clavicle armor base
        paint.shader = LinearGradient(
            cx - unit * 1.1f, headCy + unit * 0.85f,
            cx + unit * 1.1f, headCy + unit * 1.85f,
            intArrayOf(Color.rgb(38, 44, 56), Color.rgb(12, 15, 21), Color.rgb(26, 31, 40)),
            null,
            Shader.TileMode.CLAMP,
        )
        path.reset()
        path.moveTo(cx - unit * 0.38f, headCy + unit * 0.85f)
        path.lineTo(cx + unit * 0.38f, headCy + unit * 0.85f)
        path.lineTo(cx + unit * 1.25f, headCy + unit * 1.72f)
        path.lineTo(cx - unit * 1.25f, headCy + unit * 1.72f)
        path.close()
        canvas.drawPath(path, paint)
        paint.shader = null

        // Hydraulic neck pistons
        strokePaint.color = Color.rgb(66, 74, 88)
        strokePaint.strokeWidth = unit * 0.055f
        canvas.drawLine(cx - unit * 0.34f, headCy + unit * 0.86f, cx - unit * 0.48f, headCy + unit * 1.50f, strokePaint)
        canvas.drawLine(cx + unit * 0.34f, headCy + unit * 0.86f, cx + unit * 0.48f, headCy + unit * 1.50f, strokePaint)

        // Sternum glowing notch
        paint.color = Color.argb((180 * curGlow).toInt().coerceIn(20, 220), Color.red(intelAccent), Color.green(intelAccent), Color.blue(intelAccent))
        rect.set(cx - unit * 0.04f, headCy + unit * 1.26f, cx + unit * 0.04f, headCy + unit * 1.54f)
        canvas.drawRoundRect(rect, unit * 0.02f, unit * 0.02f, paint)

        canvas.restore()

        // Main Head Group
        canvas.save()
        val headTiltDeg = (sin(elapsed * 0.33f) * 1.6f) + curGazeX * 3.5f
        canvas.translate(cx + swayX, headCy + swayY)
        canvas.rotate(headTiltDeg)

        val sweepShift = sin(elapsed * 0.5f) * unit * 0.7f

        // Outer Cranium Black Chrome Helmet
        paint.shader = LinearGradient(
            -unit + sweepShift, -unit * 1.2f,
            unit + sweepShift * 0.4f, unit * 1.1f,
            intArrayOf(
                Color.rgb(68, 76, 92),
                Color.rgb(20, 24, 32),
                Color.rgb(48, 54, 66),
                Color.rgb(10, 12, 16),
            ),
            floatArrayOf(0f, 0.36f, 0.65f, 1f),
            Shader.TileMode.CLAMP,
        )
        path.reset()
        path.moveTo(0f, -unit * 1.18f)
        path.lineTo(unit * 0.68f, -unit * 0.88f)
        path.lineTo(unit * 0.88f, -unit * 0.16f)
        path.lineTo(unit * 0.78f, unit * 0.48f)
        path.lineTo(unit * 0.48f, unit * 0.90f)
        path.lineTo(0f, unit * 1.04f)
        path.lineTo(-unit * 0.48f, unit * 0.90f)
        path.lineTo(-unit * 0.78f, unit * 0.48f)
        path.lineTo(-unit * 0.88f, -unit * 0.16f)
        path.lineTo(-unit * 0.68f, -unit * 0.88f)
        path.close()
        canvas.drawPath(path, paint)

        // Subtle polished rim highlight
        strokePaint.color = Color.argb(125, 130, 144, 166)
        strokePaint.strokeWidth = unit * 0.018f
        canvas.drawPath(path, strokePaint)

        // Sagittal central chrome crest
        paint.shader = LinearGradient(
            -unit * 0.09f, -unit * 1.16f,
            unit * 0.09f, -unit * 0.2f,
            intArrayOf(Color.rgb(122, 132, 150), Color.rgb(34, 39, 48), Color.rgb(18, 22, 28)),
            null,
            Shader.TileMode.CLAMP,
        )
        path.reset()
        path.moveTo(-unit * 0.09f, -unit * 1.12f)
        path.lineTo(unit * 0.09f, -unit * 1.12f)
        path.lineTo(unit * 0.055f, -unit * 0.24f)
        path.lineTo(-unit * 0.055f, -unit * 0.24f)
        path.close()
        canvas.drawPath(path, paint)
        paint.shader = null

        // Forehead center micro-seam light
        paint.color = Color.argb((180 * curGlow).toInt().coerceIn(20, 220), Color.red(intelAccent), Color.green(intelAccent), Color.blue(intelAccent))
        canvas.drawRect(-unit * 0.014f, -unit * 0.72f, unit * 0.014f, -unit * 0.30f, paint)

        // Recessed Dark Graphite Orbital Visor Cavity
        paint.color = Color.rgb(6, 7, 11)
        path.reset()
        path.moveTo(-unit * 0.68f, -unit * 0.26f)
        path.lineTo(unit * 0.68f, -unit * 0.26f)
        path.lineTo(unit * 0.60f, unit * 0.06f)
        path.lineTo(-unit * 0.60f, unit * 0.06f)
        path.close()
        canvas.drawPath(path, paint)

        // Expressive Luminous Eyes with Articulated Eyelids
        val eyeGazeShiftX = curGazeX * unit * 0.045f
        val eyeGazeShiftY = curGazeY * unit * 0.025f
        drawEye(canvas, -1f, unit, eyeGazeShiftX, eyeGazeShiftY, eyeAccent, intelAccent)
        drawEye(canvas, 1f, unit, eyeGazeShiftX, eyeGazeShiftY, eyeAccent, intelAccent)

        // Visor Scanning Beam during THINKING
        if (curScanAlpha > 0.03f) {
            val scanY = -unit * 0.10f + sin(elapsed * 3.4f) * unit * 0.13f
            paint.shader = LinearGradient(
                0f, scanY - unit * 0.09f,
                0f, scanY + unit * 0.09f,
                intArrayOf(
                    Color.TRANSPARENT,
                    Color.argb((curScanAlpha * 210).toInt().coerceIn(0, 220), 34, 211, 238),
                    Color.TRANSPARENT,
                ),
                null,
                Shader.TileMode.CLAMP,
            )
            canvas.drawRect(-unit * 0.64f, scanY - unit * 0.09f, unit * 0.64f, scanY + unit * 0.09f, paint)
            paint.shader = null
        }

        // Articulated Angled Armored Brow Plates
        for (side in floatArrayOf(-1f, 1f)) {
            canvas.save()
            canvas.translate(side * unit * 0.12f, -unit * 0.22f)
            canvas.rotate(side * -curBrowTilt * 22f)
            paint.shader = LinearGradient(
                0f, -unit * 0.12f, side * unit * 0.54f, unit * 0.06f,
                intArrayOf(Color.rgb(92, 102, 118), Color.rgb(24, 28, 36)),
                null,
                Shader.TileMode.CLAMP,
            )
            path.reset()
            path.moveTo(0f, -unit * 0.02f)
            path.lineTo(side * unit * 0.54f, -unit * 0.16f)
            path.lineTo(side * unit * 0.60f, -unit * 0.03f)
            path.lineTo(side * unit * 0.06f, unit * 0.09f)
            path.close()
            canvas.drawPath(path, paint)
            paint.shader = null
            canvas.restore()
        }

        // Sculpted Nose Bridge Crest
        paint.shader = LinearGradient(
            -unit * 0.09f, -unit * 0.08f,
            unit * 0.09f, unit * 0.34f,
            intArrayOf(Color.rgb(104, 114, 132), Color.rgb(22, 26, 34), Color.rgb(54, 62, 74)),
            null,
            Shader.TileMode.CLAMP,
        )
        path.reset()
        path.moveTo(-unit * 0.06f, -unit * 0.14f)
        path.lineTo(unit * 0.06f, -unit * 0.14f)
        path.lineTo(unit * 0.105f, unit * 0.28f)
        path.lineTo(0f, unit * 0.36f)
        path.lineTo(-unit * 0.105f, unit * 0.28f)
        path.close()
        canvas.drawPath(path, paint)
        paint.shader = null

        // Sculpted Cheekbone Accent Vents
        strokePaint.color = Color.argb((190 * curGlow).toInt().coerceIn(25, 220), Color.red(intelAccent), Color.green(intelAccent), Color.blue(intelAccent))
        strokePaint.strokeWidth = unit * 0.018f
        canvas.drawLine(-unit * 0.60f, unit * 0.22f, -unit * 0.30f, unit * 0.32f, strokePaint)
        canvas.drawLine(unit * 0.60f, unit * 0.22f, unit * 0.30f, unit * 0.32f, strokePaint)

        // Recessed Vocal Chamber & Harmonic Equalizer Bars
        val mouthGap = curJaw * unit * 0.16f
        paint.color = Color.rgb(6, 7, 10)
        rect.set(-unit * 0.34f, unit * 0.44f, unit * 0.34f, unit * 0.56f + mouthGap)
        canvas.drawRoundRect(rect, unit * 0.04f, unit * 0.04f, paint)

        val barCount = 7
        val barSpacing = unit * 0.075f
        val chamberCenterY = (rect.top + rect.bottom) * 0.5f
        for (i in 0 until barCount) {
            val offset = i - (barCount - 1) / 2f
            val weight = 1f - abs(offset) * 0.2f
            val barLevel = when (mode) {
                UltronMode.SPEAKING -> {
                    val wave = 0.45f + 0.55f * abs(sin(elapsed * 15f + i * 0.85f))
                    (0.18f + curJaw * wave * weight * 1.0f)
                }
                UltronMode.LISTENING -> 0.14f + curAudio * (0.5f + 0.5f * abs(sin(elapsed * 11f + i))) * weight
                UltronMode.THINKING -> 0.14f + max(0f, sin(elapsed * 5.2f - i * 0.5f)) * 0.36f
                UltronMode.SLEEPING -> 0.08f
                else -> 0.12f + max(0f, curBreath) * 0.08f
            }
            val barH = (unit * 0.11f + mouthGap * 0.72f) * barLevel.coerceIn(0.08f, 1.05f)
            val bx = offset * barSpacing
            paint.color = Color.argb(
                (170 * curGlow + 65).toInt().coerceIn(30, 255),
                Color.red(if (mode == UltronMode.LISTENING || mode == UltronMode.THINKING) intelAccent else eyeAccent),
                Color.green(if (mode == UltronMode.LISTENING || mode == UltronMode.THINKING) intelAccent else eyeAccent),
                Color.blue(if (mode == UltronMode.LISTENING || mode == UltronMode.THINKING) intelAccent else eyeAccent),
            )
            canvas.drawRoundRect(
                bx - unit * 0.018f,
                chamberCenterY - barH * 0.5f,
                bx + unit * 0.018f,
                chamberCenterY + barH * 0.5f,
                unit * 0.01f,
                unit * 0.01f,
                paint,
            )
        }

        // Articulated Lower Jaw & Chin Armor Shield (slides downward realistically on speech)
        canvas.save()
        canvas.translate(0f, mouthGap)
        paint.shader = LinearGradient(
            -unit * 0.48f, unit * 0.54f,
            unit * 0.48f, unit * 1.02f,
            intArrayOf(Color.rgb(66, 74, 88), Color.rgb(18, 22, 30), Color.rgb(44, 50, 62)),
            null,
            Shader.TileMode.CLAMP,
        )
        path.reset()
        path.moveTo(-unit * 0.48f, unit * 0.54f)
        path.lineTo(unit * 0.48f, unit * 0.54f)
        path.lineTo(unit * 0.36f, unit * 0.88f)
        path.lineTo(0f, unit * 1.02f)
        path.lineTo(-unit * 0.36f, unit * 0.88f)
        path.close()
        canvas.drawPath(path, paint)

        strokePaint.color = Color.argb(120, 148, 160, 180)
        strokePaint.strokeWidth = unit * 0.016f
        canvas.drawPath(path, strokePaint)

        // Metallic chin bevel ridge
        paint.color = Color.rgb(74, 84, 100)
        canvas.drawRect(-unit * 0.08f, unit * 0.66f, unit * 0.08f, unit * 0.90f, paint)
        canvas.restore()

        canvas.restore()
    }

    private fun drawEye(
        canvas: Canvas,
        side: Float,
        unit: Float,
        gazeX: Float,
        gazeY: Float,
        eyeColor: Int,
        intelColor: Int,
    ) {
        val ex = side * unit * 0.33f
        val ey = -unit * 0.095f
        val ew = unit * 0.25f
        val eh = unit * 0.068f * curOpen.coerceIn(0.05f, 1.05f)

        // Soft additive bloom halo around luminous eye
        val haloColor = if (mode == UltronMode.LISTENING || mode == UltronMode.THINKING) intelColor else eyeColor
        paint.shader = RadialGradient(
            ex + gazeX,
            ey + gazeY,
            ew * 1.28f,
            intArrayOf(
                Color.argb((175 * curGlow).toInt().coerceIn(0, 210), Color.red(haloColor), Color.green(haloColor), Color.blue(haloColor)),
                Color.TRANSPARENT,
            ),
            null,
            Shader.TileMode.CLAMP,
        )
        canvas.drawCircle(ex + gazeX, ey + gazeY, ew * 1.28f, paint)
        paint.shader = null

        // Sharp angular eye lens shape
        path.reset()
        path.moveTo(ex - side * ew * 0.85f, ey - eh * 0.25f)
        path.lineTo(ex + side * ew * 0.92f, ey - eh * 0.88f)
        path.lineTo(ex + side * ew * 0.80f, ey + eh * 0.65f)
        path.lineTo(ex - side * ew * 0.82f, ey + eh * 0.85f)
        path.close()
        paint.color = eyeColor
        canvas.drawPath(path, paint)

        // Luminous iris core tracking user gaze
        if (curOpen > 0.2f) {
            paint.color = Color.argb(
                (240 * curGlow).toInt().coerceIn(0, 255),
                255,
                235,
                240,
            )
            canvas.drawCircle(ex + gazeX * 0.85f, ey + gazeY * 0.85f, eh * 0.45f, paint)
        }
    }
}
