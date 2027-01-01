package com.marcschaar.kudoscare;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/**
 * Health Connect zeigt neben jeder Freigabe einen Link „Datenschutz“ und erwartet, dass die App ihn
 * beantwortet. Ohne diese Ansicht erscheint das Fenster mit den Freigaben gar nicht erst. Eigene
 * Ansicht statt MainActivity: die würde das offene Fenster schließen.
 */
public class HealthPrivacyActivity extends Activity {

    private static final Uri PRIVACY = Uri.parse("https://kudoscare.marc-schaar.com/datenschutz");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, PRIVACY));
        } catch (ActivityNotFoundException noBrowser) {
            // Dann bleibt der Link in der Fußzeile der App.
        }
        finish();
    }
}
