package com.severgames.glowtrail;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Glowtrail на Android.
 *
 * - Нативный Sentry стартует до веб-вью (как AppDelegate на iOS), чтобы ловить и падения на запуске.
 * - Edge-to-edge на всех версиях (Android 15+ его требует, на 16 отключить нельзя): приложение рисуется под
 *   системными панелями, а веб-вью сдвигаем внутрь — на высоту статус-бара, панели навигации (жесты или 3 кнопки),
 *   выреза камеры и клавиатуры. Полосы под панелями — фон окна в цвет игры (#0b0f27), значки панелей светлые.
 * - Системный размер шрифта не влияет на вёрстку: textZoom = 100 (игра сама подбирает надписи, UIText.ts).
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        NativeSentry.start(this);
        super.onCreate(savedInstanceState);
        // После super.onCreate: Capacitor там ставит тему без заголовка и разметку. Раньше — окно создалось бы
        // с темой заставки, и сверху осталась бы системная полоса с названием.
        // Тёмные полупрозрачные панели не нужны: фон окна под ними уже цвета игры, значки — светлые.
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        WebSettings settings = webView.getSettings();
        settings.setTextZoom(100);
        applyInsets(webView);
    }

    /** Отступы веб-вью: системные панели, вырез и клавиатура (с edge-to-edge adjustResize сам не работает). */
    private static void applyInsets(View webView) {
        ViewCompat.setOnApplyWindowInsetsListener(webView, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            int bottom = Math.max(bars.bottom, ime.bottom);
            if (mlp.leftMargin != bars.left || mlp.topMargin != bars.top || mlp.rightMargin != bars.right || mlp.bottomMargin != bottom) {
                mlp.leftMargin = bars.left;
                mlp.topMargin = bars.top;
                mlp.rightMargin = bars.right;
                mlp.bottomMargin = bottom;
                v.setLayoutParams(mlp);
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(webView);
    }
}
