package com.atochess.ui.main

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.addCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import com.atochess.databinding.ActivitySplashBinding
import com.atochess.ui.BaseActivity
import com.atochess.util.PreferencesManager
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Pantalla de inicio: logo de Atocha Tecnologías sobre blanco. Elige una paleta
 * al azar (distinta de la anterior) para toda la sesión y luego abre el selector
 * de idioma (primera vez) o el menú principal. La pantalla completa la da el tema Splash.
 */
class SplashActivity : BaseActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val binding = ActivitySplashBinding.inflate(layoutInflater)
        setContentView(binding.root)

        // Presentación limpia: blanco hasta la zona de la cámara (si no, Android la
        // deja en negro) y sin barras del sistema mientras dura el splash.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        matchSystemBarIcons(Color.WHITE)   // íconos oscuros si el usuario las hace aparecer
        WindowCompat.getInsetsController(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        val prefs = PreferencesManager.getInstance(this)
        val count = AppPalettes.all.size
        if (count > 1) {
            val prevIdx = prefs.activePaletteIndex
            prefs.activePaletteIndex = (0 until count).filter { it != prevIdx }.random()
        }

        binding.ivSplash.alpha = 0f
        binding.ivSplash.animate().alpha(1f).setDuration(500).start()

        onBackPressedDispatcher.addCallback(this) { /* sin "atrás" durante el splash */ }

        lifecycleScope.launch {
            delay(2000)
            val next = if (prefs.selectedLanguage.isEmpty()) LanguageSelectActivity::class.java
                       else MainActivity::class.java
            startActivity(Intent(this@SplashActivity, next))
            @Suppress("DEPRECATION")
            overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
            finish()
        }
    }
}
