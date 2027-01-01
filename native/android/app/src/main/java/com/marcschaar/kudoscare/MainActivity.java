package com.marcschaar.kudoscare;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.content.IntentCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HealthPlugin.class);
        // Nach einem Neuaufbau der Ansicht (Drehen, wenig Speicher) ist die Datei schon angekommen.
        setIntent(savedInstanceState == null ? asOpened(getIntent()) : new Intent(Intent.ACTION_MAIN));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(asOpened(intent));
    }

    /**
     * Eine geteilte Datei kommt im Anhang, eine geöffnete als Adresse. Capacitor meldet der Seite nur
     * Adressen (appUrlOpen), darum wird aus dem Teilen ein Öffnen.
     */
    private static Intent asOpened(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return intent;
        Uri file = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        // Nur was eine andere App freigibt. Ein Pfad (file:) könnte auf die eigenen Daten zeigen.
        if (file == null || !"content".equals(file.getScheme())) return intent;
        return new Intent(Intent.ACTION_VIEW, file).addFlags(intent.getFlags());
    }
}
