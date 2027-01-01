/**
 * Tests rechnen deutsch und metrisch, egal wie Rechner oder CI eingestellt sind. Sonst hinge jede
 * Erwartung mit Komma oder „km“ an der Sprache des Browsers, in dem sie läuft.
 */
localStorage.setItem('kudos.language', 'de');
localStorage.setItem('kudos.units', 'metric');
