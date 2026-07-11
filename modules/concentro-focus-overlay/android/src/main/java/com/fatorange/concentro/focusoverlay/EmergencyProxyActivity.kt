package com.fatorange.concentro.focusoverlay

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle

class EmergencyProxyActivity : Activity() {
  companion object {
    const val EXTRA_ACTION = "emergency_action"
    const val EXTRA_URI = "emergency_uri"
    var onReturnToFocus: (() -> Unit)? = null
  }

  private var externalAppOpened = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    externalAppOpened = savedInstanceState?.getBoolean("externalAppOpened") ?: false
  }

  override fun onResume() {
    super.onResume()

    if (externalAppOpened) {
      restoreFocusOverlay()
      return
    }

    externalAppOpened = true
    val action = intent.getStringExtra(EXTRA_ACTION) ?: Intent.ACTION_DIAL
    val uri = intent.getStringExtra(EXTRA_URI)?.let(Uri::parse) ?: Uri.EMPTY
    try {
      startActivity(Intent(action, uri))
    } catch (_: ActivityNotFoundException) {
      restoreFocusOverlay()
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    outState.putBoolean("externalAppOpened", externalAppOpened)
    super.onSaveInstanceState(outState)
  }

  private fun restoreFocusOverlay() {
    onReturnToFocus?.invoke()
    onReturnToFocus = null
    finish()
  }
}
