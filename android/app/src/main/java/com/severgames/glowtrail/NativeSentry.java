package com.severgames.glowtrail;

import android.content.Context;
import io.sentry.android.core.SentryAndroid;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Ранний старт нативного Sentry (DSN из capacitor.config.json → plugins.GlowtrailNative.sentryDsn; его пишет
 * `cap sync` из VITE_SENTRY_DSN, см. capacitor.config.ts). Нет DSN — Sentry не запускается. Позже JS
 * (src/monitoring/sentry.ts) инициализирует Sentry ещё раз с полными настройками — с тем же DSN.
 */
final class NativeSentry {

    private NativeSentry() {}

    static void start(Context context) {
        try {
            JSONObject cfg = config(context);
            String dsn = cfg != null ? cfg.optString("sentryDsn", "") : "";
            if (!dsn.startsWith("https://")) return;
            String release = cfg.optString("release", "");
            String dist = cfg.optString("dist", "");
            SentryAndroid.init(context, options -> {
                options.setDsn(dsn);
                if (!release.isEmpty()) options.setRelease(release);
                if (!dist.isEmpty()) options.setDist(dist);
                options.setEnvironment(environment(cfg.optString("environment", "")));
                // Как в JS (src/monitoring/sentry.ts): только ошибки и падения, без персональных данных.
                options.setSendDefaultPii(false);
                options.setTracesSampleRate(0.0);
                options.setMaxBreadcrumbs(50);
                options.setAnrEnabled(true);
            });
        } catch (Throwable ignored) {
            // Отчёты о сбоях — не повод не запуститься.
        }
    }

    /** Как sentryEnvironment в src/monitoring/sentryConfig.ts: debug-сборка — development, beta — closed-test. */
    static String environment(String value) {
        if (BuildConfig.DEBUG) return "development";
        switch (value) {
            case "development":
            case "testflight":
            case "closed-test":
            case "production":
                return value;
            default:
                return "closed-test";
        }
    }

    private static JSONObject config(Context context) {
        try (InputStream in = context.getAssets().open("capacitor.config.json")) {
            byte[] data = new byte[in.available()];
            int read = 0;
            while (read < data.length) {
                int n = in.read(data, read, data.length - read);
                if (n < 0) break;
                read += n;
            }
            JSONObject json = new JSONObject(new String(data, 0, read, StandardCharsets.UTF_8));
            JSONObject plugins = json.optJSONObject("plugins");
            return plugins != null ? plugins.optJSONObject("GlowtrailNative") : null;
        } catch (Exception e) {
            return null;
        }
    }
}
