package com.elmundodeloscaidos.game;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Carcasa Android de EL MUNDO DE LOS CAÍDOS.
 *
 *  1) PANTALLA COMPLETA de verdad (immersive sticky): sin barra de estado ni de
 *     navegación; vuelven con un gesto y se esconden solas.
 *  2) BORDE A BORDE: el lienzo llega al notch y a las esquinas redondeadas
 *     (LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES).
 *  3) SAFE AREA al JS: los insets reales (barras + recorte de pantalla) se
 *     publican en window.__insets (en px CSS) y se avisa con window.__onInsets().
 *     El pad táctil los usa para no quedar nunca bajo el notch o la barra.
 *  4) BOTÓN BACK: se pregunta al juego (window.__androidBack()). Si lo gestiona
 *     —abrir la pausa, volver de un menú— no pasa nada más; si no, la app se va
 *     al fondo. NUNCA se cierra el juego de un toque accidental.
 */
public class MainActivity extends BridgeActivity {

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(Color.TRANSPARENT);

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(lp);
    }

    hideBars();
    publishInsets();
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) hideBars();
  }

  @Override
  public void onResume() {
    super.onResume();
    hideBars();
  }

  /** Immersive sticky: las barras se ocultan y sólo asoman con un gesto. */
  private void hideBars() {
    View decor = getWindow().getDecorView();
    WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), decor);
    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    c.hide(WindowInsetsCompat.Type.systemBars());
  }

  /** Escucha los insets del sistema y los manda al JS cada vez que cambian. */
  private void publishInsets() {
    final View decor = getWindow().getDecorView();
    ViewCompat.setOnApplyWindowInsetsListener(decor, (v, windowInsets) -> {
      Insets in = windowInsets.getInsets(
          WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      float d = getResources().getDisplayMetrics().density;
      if (d <= 0f) d = 1f;
      sendInsets(
          Math.round(in.left / d), Math.round(in.top / d),
          Math.round(in.right / d), Math.round(in.bottom / d));
      return windowInsets;   // no se consumen: el WebView también los necesita para env(safe-area-*)
    });
  }

  private void sendInsets(final int l, final int t, final int r, final int b) {
    final WebView web = webView();
    if (web == null) return;
    final String js = "window.__insets={left:" + l + ",top:" + t + ",right:" + r + ",bottom:" + b + "};"
        + "if(window.__onInsets)window.__onInsets();";
    web.post(() -> {
      try {
        web.evaluateJavascript(js, null);
      } catch (Exception ignored) {
        // el WebView aún no está listo: el siguiente cambio de insets lo reintentará
      }
    });
  }

  private WebView webView() {
    try {
      return this.bridge != null ? this.bridge.getWebView() : null;
    } catch (Exception e) {
      return null;
    }
  }

  /** BACK: primero decide el juego; si no lo gestiona, la app al fondo (no se cierra). */
  @Override
  public void onBackPressed() {
    final WebView web = webView();
    if (web == null) {
      moveTaskToBack(true);
      return;
    }
    final String js = "(function(){try{return !!(window.__androidBack&&window.__androidBack());}"
        + "catch(e){return false;}})()";
    try {
      web.evaluateJavascript(js, value -> {
        if (!"true".equals(value)) moveTaskToBack(true);
      });
    } catch (Exception e) {
      moveTaskToBack(true);
    }
  }
}
