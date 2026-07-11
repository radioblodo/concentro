package com.fatorange.concentro.focusoverlay

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.AcknowledgePurchaseParams
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ConcentroFocusOverlayModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val windowManager: WindowManager
    get() = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  private val handler = Handler(Looper.getMainLooper())
  private var overlayView: View? = null
  private var focusGuardEnabled = false
  private var billingClient: BillingClient? = null
  private var breaksRemaining = 0
  private var breakSeconds = 180
  private var sessionEndTimeEpochMs = 0L
  private var completionSoundPlayed = false
  private var updateRunnable: Runnable? = null
  private var breakRunnable: Runnable? = null
  private var sessionEndRunnable: Runnable? = null
  private var emergencyPhoneNumber: String? = null
  private var emergencySmsNumber: String? = null
  private var overlayTitle: TextView? = null
  private var overlayBanner: TextView? = null
  private var overlayTimerLabel: TextView? = null
  private var overlayTimer: TextView? = null
  private var overlayBreakButton: Button? = null
  private val encouragements = listOf(
    "Discipline is choosing what you want most over what you want now.",
    "Protect this moment. Your attention is building your future.",
    "Small, focused steps create remarkable results.",
    "Stay with the task. The urge to switch will pass.",
    "You do not need more motivation. Keep the promise you made."
  )

  override fun definition() = ModuleDefinition {
    Name("ConcentroFocusOverlay")

    AsyncFunction("canDrawOverlaysAsync") {
      canDrawOverlays()
    }

    AsyncFunction("openOverlaySettingsAsync") {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${context.packageName}")
      )
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    AsyncFunction("startFocusGuardAsync") { options: Map<String, Any?> ->
      // A completed session intentionally leaves its congratulations overlay
      // visible. Always discard that view before constructing a new session.
      hideOverlay()
      focusGuardEnabled = true
      breaksRemaining = (options["breakAllowance"] as? Number)?.toInt() ?: 3
      breakSeconds = (options["breakSeconds"] as? Number)?.toInt() ?: 180
      sessionEndTimeEpochMs =
        (options["sessionEndTimeEpochMs"] as? Number)?.toLong() ?: 0L
      completionSoundPlayed = false
      emergencyPhoneNumber = options["emergencyPhoneNumber"] as? String
      emergencySmsNumber = options["emergencySmsNumber"] as? String

      cancelAllRunnables()
      val delayMs = sessionEndTimeEpochMs - System.currentTimeMillis()
      if (delayMs > 0) {
        val r = Runnable {
          sessionEndRunnable = null
          onSessionCompleted()
        }
        sessionEndRunnable = r
        handler.postDelayed(r, delayMs)
      } else {
        onSessionCompleted()
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopFocusGuardAsync") {
      focusGuardEnabled = false
      cancelAllRunnables()
      hideOverlay()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("completeFocusGuardAsync") {
      focusGuardEnabled = false
      cancelAllRunnables()
      renderCompletionState()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("showOverlayAsync") {
      showOverlay()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hideOverlayAsync") {
      hideOverlay()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("playCompletionSoundAsync") {
      playCompletionSound()
    }.runOnQueue(Queues.MAIN)
  }

  private fun canDrawOverlays(): Boolean {
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
  }

  private fun showOverlay() {
    if (!focusGuardEnabled || overlayView != null || !canDrawOverlays()) {
      return
    }

    val layout = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(52), dp(24), dp(48))
      background = roundedBackground(Color.rgb(8, 15, 31), 0f)
    }

    overlayView = layout
    buildNormalOverlayLayout(layout)

    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
      },
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_FULLSCREEN or
        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }

    @Suppress("DEPRECATION")
    layout.systemUiVisibility =
      View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
        View.SYSTEM_UI_FLAG_FULLSCREEN or
        View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_LAYOUT_STABLE

    overlayView = layout
    windowManager.addView(layout, params)
    val currentTimer = overlayTimer
    val currentBanner = overlayBanner
    if (currentTimer != null && currentBanner != null) {
      startOverlayUpdates(currentTimer, currentBanner)
    }
  }

  private fun hideOverlay() {
    stopOverlayUpdates()
    overlayView?.let { view ->
      windowManager.removeView(view)
      overlayView = null
      overlayTitle = null
      overlayBanner = null
      overlayTimerLabel = null
      overlayTimer = null
      overlayBreakButton = null
    }
  }

  private fun startBreak() {
    if (breaksRemaining <= 0) {
      return
    }

    breaksRemaining -= 1
    hideOverlay()
    openHomeScreen()

    breakRunnable?.let { handler.removeCallbacks(it) }
    val r = Runnable {
      breakRunnable = null
      if (focusGuardEnabled) {
        showOverlay()
      }
    }
    breakRunnable = r
    handler.postDelayed(r, breakSeconds * 1000L)
  }

  private fun openHomeScreen() {
    val intent = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(intent)
  }

  private fun makeButton(
    text: String,
    primary: Boolean = false,
    onClick: () -> Unit
  ): Button {
    return Button(context).apply {
      this.text = text
      textSize = 15f
      isAllCaps = false
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(if (primary) Color.rgb(8, 15, 31) else Color.WHITE)
      background = roundedBackground(
        if (primary) Color.rgb(129, 140, 248) else Color.rgb(30, 41, 59),
        16f
      )
      setOnClickListener { onClick() }
    }
  }

  private fun stopOverlayUpdates() {
    updateRunnable?.let {
      handler.removeCallbacks(it)
      updateRunnable = null
    }
  }

  private fun startOverlayUpdates(timer: TextView, banner: TextView) {
    stopOverlayUpdates()
    val startedAt = System.currentTimeMillis()
    val update = object : Runnable {
      override fun run() {
        if (overlayView == null) return
        val millisLeft = (sessionEndTimeEpochMs - System.currentTimeMillis()).coerceAtLeast(0)
        val totalSeconds = (millisLeft + 999) / 1000
        val hours = totalSeconds / 3600
        val minutes = (totalSeconds % 3600) / 60
        val seconds = totalSeconds % 60
        timer.text = if (hours > 0) {
          String.format("%02d:%02d:%02d", hours, minutes, seconds)
        } else {
          String.format("%02d:%02d", minutes, seconds)
        }
        val quoteIndex =
          (((System.currentTimeMillis() - startedAt) / 8000) % encouragements.size).toInt()
        banner.text = encouragements[quoteIndex]
        if (millisLeft == 0L && !completionSoundPlayed) {
          onSessionCompleted()
          return
        }
        handler.postDelayed(this, 1000L)
      }
    }
    updateRunnable = update
    handler.post(update)
  }

  private fun matchWidthParams(top: Int = 0, bottom: Int = 0) =
    LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      topMargin = dp(top)
      bottomMargin = dp(bottom)
    }

  private fun roundedBackground(color: Int, radiusDp: Float) =
    GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      setColor(color)
      cornerRadius = dp(radiusDp.toInt()).toFloat()
    }

  private fun dp(value: Int): Int =
    (value * context.resources.displayMetrics.density).toInt()

  private fun openApp() {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    context.startActivity(intent)
    hideOverlay()
  }

  private fun openDialer() {
    val number = emergencyPhoneNumber?.takeIf { it.isNotBlank() } ?: ""
    openEmergencyApp(Intent.ACTION_DIAL, Uri.parse("tel:$number"))
  }

  private fun openSms() {
    val number = emergencySmsNumber?.takeIf { it.isNotBlank() } ?: ""
    openEmergencyApp(Intent.ACTION_SENDTO, Uri.parse("smsto:$number"))
  }

  private fun openEmergencyApp(action: String, uri: Uri) {
    EmergencyProxyActivity.onReturnToFocus = {
      handler.post {
        if (focusGuardEnabled && overlayView == null) {
          showOverlay()
        }
      }
    }
    hideOverlay()
    val intent = Intent(context, EmergencyProxyActivity::class.java).apply {
      putExtra(EmergencyProxyActivity.EXTRA_ACTION, action)
      putExtra(EmergencyProxyActivity.EXTRA_URI, uri.toString())
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(intent)
  }

  private fun playCompletionSound() {
    if (completionSoundPlayed) return
    completionSoundPlayed = true
    val toneGenerator = ToneGenerator(AudioManager.STREAM_MUSIC, 100)
    val soundHandler = Handler(Looper.getMainLooper())
    toneGenerator.startTone(ToneGenerator.TONE_DTMF_6, 160)
    soundHandler.postDelayed({
      toneGenerator.startTone(ToneGenerator.TONE_DTMF_9, 220)
      soundHandler.postDelayed({ toneGenerator.release() }, 300L)
    }, 190L)
  }

  private fun renderCompletionState() {
    stopOverlayUpdates()
    overlayTitle?.text = "SESSION COMPLETE"
    overlayTimerLabel?.text = "FOCUS GOAL ACHIEVED"
    overlayTimer?.text = "00:00"
    overlayBanner?.text =
      "Congratulations! You kept your commitment and finished strong."
    overlayBreakButton?.visibility = View.GONE
  }

  private fun cancelAllRunnables() {
    stopOverlayUpdates()
    breakRunnable?.let {
      handler.removeCallbacks(it)
      breakRunnable = null
    }
    sessionEndRunnable?.let {
      handler.removeCallbacks(it)
      sessionEndRunnable = null
    }
  }

  private fun onSessionCompleted() {
    if (completionSoundPlayed) return
    playCompletionSound()

    if (overlayView == null) {
      val wasEnabled = focusGuardEnabled
      focusGuardEnabled = true
      showOverlay()
      focusGuardEnabled = wasEnabled
    }
    focusGuardEnabled = false
    cancelAllRunnables()
    renderCompletionState()
  }

  private fun buildNormalOverlayLayout(layout: LinearLayout) {
    layout.removeAllViews()

    val title = TextView(context).apply {
      text = "FOCUS MODE"
      setTextColor(Color.WHITE)
      textSize = 13f
      letterSpacing = 0.18f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    }
    overlayTitle = title

    val banner = TextView(context).apply {
      text = encouragements.first()
      setTextColor(Color.rgb(224, 231, 255))
      textSize = 18f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(dp(22), dp(24), dp(22), dp(24))
      background = roundedBackground(Color.rgb(25, 38, 67), 20f)
    }
    overlayBanner = banner

    val timerLabel = TextView(context).apply {
      text = "TIME REMAINING"
      setTextColor(Color.rgb(148, 163, 184))
      textSize = 12f
      letterSpacing = 0.12f
      gravity = Gravity.CENTER
    }
    overlayTimerLabel = timerLabel

    val timer = TextView(context).apply {
      setTextColor(Color.WHITE)
      textSize = 52f
      typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
      gravity = Gravity.CENTER
    }
    overlayTimer = timer

    val breakButton = Button(context).apply {
      text = "Emergency use"
      textSize = 16f
      isAllCaps = false
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.TRANSPARENT, 0f)
      isEnabled = breaksRemaining > 0
      setOnLongClickListener {
        if (breaksRemaining > 0) {
          startBreak()
          true
        } else {
          false
        }
      }
      setOnClickListener {
        text = "Hold down to use!"
        postDelayed({
          if (overlayBreakButton != null && focusGuardEnabled) {
            text = "Emergency use"
          }
        }, 2000L)
      }
    }
    overlayBreakButton = breakButton

    val quitButton = Button(context).apply {
      text = "QUIT"
      textSize = 15f
      isAllCaps = true
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.BLACK, 24f)
      setPadding(dp(36), dp(12), dp(36), dp(12))
      setOnClickListener {
        renderQuitConfirmationState()
      }
    }

    val bottomRow = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }

    val spacer = View(context)
    val spacerParams = LinearLayout.LayoutParams(0, 1, 1f)

    bottomRow.addView(breakButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))
    bottomRow.addView(spacer, spacerParams)
    bottomRow.addView(quitButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))

    val bottomParams = LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      topMargin = dp(16)
      bottomMargin = dp(16)
    }

    layout.addView(title, matchWidthParams(top = 0, bottom = 26))
    layout.addView(banner, matchWidthParams(bottom = 38))
    layout.addView(timerLabel, matchWidthParams(bottom = 4))
    layout.addView(timer, matchWidthParams(bottom = 30))
    layout.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
    layout.addView(bottomRow, bottomParams)

    startOverlayUpdates(timer, banner)
  }

  private fun rebuildOverlayLayout() {
    val layout = overlayView as? LinearLayout ?: return
    layout.gravity = Gravity.CENTER_HORIZONTAL
    layout.setPadding(dp(24), dp(52), dp(24), dp(48))
    buildNormalOverlayLayout(layout)
  }

  private fun renderQuitConfirmationState() {
    val layout = overlayView as? LinearLayout ?: return
    stopOverlayUpdates()
    layout.removeAllViews()
    layout.gravity = Gravity.CENTER_HORIZONTAL
    layout.setPadding(dp(24), dp(52), dp(24), dp(48))

    val warningTitle = TextView(context).apply {
      text = "Quit challenge?"
      setTextColor(Color.WHITE)
      textSize = 24f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    }

    val warningText = TextView(context).apply {
      text = "Are you sure?\n\nQuitting now will cost you.\n\nRemember, you still have emergency use left on the previous screen."
      setTextColor(Color.rgb(224, 231, 255))
      textSize = 16f
      gravity = Gravity.CENTER
      setPadding(0, dp(24), 0, dp(32))
    }

    val quitButton = Button(context).apply {
      text = "QUIT"
      textSize = 15f
      isAllCaps = true
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.BLACK, 24f)
      setPadding(dp(36), dp(12), dp(36), dp(12))
      setOnClickListener {
        launchSubscriptionPurchase()
      }
    }

    val cancelButton = Button(context).apply {
      text = "Cancel"
      textSize = 15f
      isAllCaps = false
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.TRANSPARENT, 0f)
      setPadding(dp(12), dp(12), dp(12), dp(12))
      setOnClickListener {
        rebuildOverlayLayout()
      }
    }

    val bottomRow = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }

    val spacer = View(context)
    val spacerParams = LinearLayout.LayoutParams(0, 1, 1f)

    bottomRow.addView(cancelButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))
    bottomRow.addView(spacer, spacerParams)
    bottomRow.addView(quitButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))

    val bottomParams = LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      topMargin = dp(16)
      bottomMargin = dp(16)
    }

    layout.addView(warningTitle, matchWidthParams(top = 40, bottom = 10))
    layout.addView(warningText, matchWidthParams())
    layout.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
    layout.addView(bottomRow, bottomParams)
  }

  private fun initBillingClient() {
    if (billingClient != null) return
    billingClient = BillingClient.newBuilder(context)
      .setListener { billingResult, purchases ->
        if (billingResult.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
          for (purchase in purchases) {
            handlePurchase(purchase)
          }
        } else {
          handler.post {
            rebuildOverlayLayout()
          }
        }
      }
      .enablePendingPurchases()
      .build()
  }

  private fun startBillingConnection(onConnected: () -> Unit) {
    val client = billingClient ?: return
    if (client.isReady) {
      onConnected()
      return
    }
    client.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(billingResult: BillingResult) {
        if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
          onConnected()
        } else {
          handler.post {
            showBillingFailureFallback()
          }
        }
      }

      override fun onBillingServiceDisconnected() {
        // Reconnection is handled automatically on next try
      }
    })
  }

  private fun handlePurchase(purchase: Purchase) {
    if (purchase.purchaseState == Purchase.PurchaseState.PURCHASED) {
      if (!purchase.isAcknowledged) {
        val acknowledgePurchaseParams = AcknowledgePurchaseParams.newBuilder()
          .setPurchaseToken(purchase.purchaseToken)
          .build()
        billingClient?.acknowledgePurchase(acknowledgePurchaseParams) { billingResult ->
          if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
            // Acknowledged
          }
        }
      }
      handler.post {
        focusGuardEnabled = false
        cancelAllRunnables()
        hideOverlay()
      }
    }
  }

  private fun launchSubscriptionPurchase() {
    initBillingClient()
    startBillingConnection {
      val activity = appContext.currentActivity
      if (activity == null) {
        handler.post {
          showBillingFailureFallback()
        }
        return@startBillingConnection
      }

      val productList = listOf(
        QueryProductDetailsParams.Product.newBuilder()
          .setProductId("concentro_commitment_fee")
          .setProductType(BillingClient.ProductType.SUBS)
          .build()
      )

      val params = QueryProductDetailsParams.newBuilder()
        .setProductList(productList)
        .build()

      billingClient?.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
        if (billingResult.responseCode == BillingClient.BillingResponseCode.OK && productDetailsList.isNotEmpty()) {
          val productDetails = productDetailsList[0]
          val subscriptionOfferDetails = productDetails.subscriptionOfferDetails
          val offerToken = subscriptionOfferDetails?.firstOrNull()?.offerToken ?: ""

          val productDetailsParamsList = listOf(
            BillingFlowParams.ProductDetailsParams.newBuilder()
              .setProductDetails(productDetails)
              .setOfferToken(offerToken)
              .build()
          )

          val billingFlowParams = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(productDetailsParamsList)
            .build()

          billingClient?.launchBillingFlow(activity, billingFlowParams)
        } else {
          handler.post {
            showBillingFailureFallback()
          }
        }
      }
    }
  }

  private fun showBillingFailureFallback() {
    val layout = overlayView as? LinearLayout ?: return
    layout.removeAllViews()
    layout.gravity = Gravity.CENTER_HORIZONTAL
    layout.setPadding(dp(24), dp(52), dp(24), dp(48))

    val title = TextView(context).apply {
      text = "BILLING UNAVAILABLE"
      setTextColor(Color.rgb(239, 68, 68))
      textSize = 20f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    }

    val message = TextView(context).apply {
      text = "The official Google Play billing sheet could not be launched.\n\n(Dev Mode: You can simulate a successful purchase below to unlock for testing)."
      setTextColor(Color.WHITE)
      textSize = 15f
      gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, dp(32))
    }

    val simulateButton = Button(context).apply {
      text = "Simulate Purchase (Unlock)"
      textSize = 15f
      isAllCaps = false
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.rgb(16, 185, 129), 16f)
      setOnClickListener {
        focusGuardEnabled = false
        cancelAllRunnables()
        hideOverlay()
      }
    }

    val cancelButton = Button(context).apply {
      text = "Cancel"
      textSize = 15f
      isAllCaps = false
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(Color.WHITE)
      background = roundedBackground(Color.TRANSPARENT, 0f)
      setPadding(dp(12), dp(12), dp(12), dp(12))
      setOnClickListener {
        rebuildOverlayLayout()
      }
    }

    val bottomRow = LinearLayout(context).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }

    val spacer = View(context)
    val spacerParams = LinearLayout.LayoutParams(0, 1, 1f)

    bottomRow.addView(cancelButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))
    bottomRow.addView(spacer, spacerParams)
    bottomRow.addView(simulateButton, LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.WRAP_CONTENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ))

    val bottomParams = LinearLayout.LayoutParams(
      LinearLayout.LayoutParams.MATCH_PARENT,
      LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply {
      topMargin = dp(16)
      bottomMargin = dp(16)
    }

    layout.addView(title, matchWidthParams(top = 40, bottom = 10))
    layout.addView(message, matchWidthParams())
    layout.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
    layout.addView(bottomRow, bottomParams)
  }
}
