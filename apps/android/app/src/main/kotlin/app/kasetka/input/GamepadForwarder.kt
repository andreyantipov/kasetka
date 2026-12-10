package app.kasetka.input

import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.webkit.WebView

/**
 * Forwards gamepad buttons and sticks to the UI as `window.kasetka.onPad(event)`.
 * Button names follow the Xbox layout used by most Android handhelds.
 */
class GamepadForwarder(private val webView: WebView) {

    private val buttons = mapOf(
        KeyEvent.KEYCODE_BUTTON_A to "a",
        KeyEvent.KEYCODE_BUTTON_B to "b",
        KeyEvent.KEYCODE_BUTTON_X to "x",
        KeyEvent.KEYCODE_BUTTON_Y to "y",
        KeyEvent.KEYCODE_BUTTON_L1 to "l1",
        KeyEvent.KEYCODE_BUTTON_R1 to "r1",
        KeyEvent.KEYCODE_BUTTON_L2 to "l2",
        KeyEvent.KEYCODE_BUTTON_R2 to "r2",
        KeyEvent.KEYCODE_BUTTON_START to "start",
        KeyEvent.KEYCODE_BUTTON_SELECT to "select",
        KeyEvent.KEYCODE_DPAD_UP to "up",
        KeyEvent.KEYCODE_DPAD_DOWN to "down",
        KeyEvent.KEYCODE_DPAD_LEFT to "left",
        KeyEvent.KEYCODE_DPAD_RIGHT to "right",
        KeyEvent.KEYCODE_BACK to "b",
    )

    private var lastX = 0
    private var lastY = 0

    fun onKey(event: KeyEvent): Boolean {
        val name = buttons[event.keyCode] ?: return false
        if (event.repeatCount > 0) return true
        val pressed = event.action == KeyEvent.ACTION_DOWN
        emit("""{"type":"button","button":"$name","pressed":$pressed}""")
        return true
    }

    /** Left stick and D-pad hat become discrete directions, so the UI handles one kind of input. */
    fun onMotion(event: MotionEvent): Boolean {
        if (event.source and InputDevice.SOURCE_JOYSTICK != InputDevice.SOURCE_JOYSTICK) return false
        val x = direction(event.getAxisValue(MotionEvent.AXIS_X) + event.getAxisValue(MotionEvent.AXIS_HAT_X))
        val y = direction(event.getAxisValue(MotionEvent.AXIS_Y) + event.getAxisValue(MotionEvent.AXIS_HAT_Y))
        if (x != lastX) {
            if (x != 0) emit("""{"type":"button","button":"${if (x < 0) "left" else "right"}","pressed":true}""")
            lastX = x
        }
        if (y != lastY) {
            if (y != 0) emit("""{"type":"button","button":"${if (y < 0) "up" else "down"}","pressed":true}""")
            lastY = y
        }
        return true
    }

    private fun direction(value: Float): Int = when {
        value < -0.5f -> -1
        value > 0.5f -> 1
        else -> 0
    }

    private fun emit(json: String) {
        webView.evaluateJavascript("window.kasetka?.onPad?.($json)", null)
    }
}
