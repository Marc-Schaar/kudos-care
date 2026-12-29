# Plan: Rollentrainer verbinden und steuern

Stand: 29. Dezember 2026. Alle drei Phasen sind gebaut, aber noch **an keiner echten Rolle
geprüft**. Bis dahin steht in der App „Beta“ daran (Menü und Seite „Rollentrainer“).

## Ziel

Der Radcomputer verbindet sich mit einem Rollentrainer. Läuft ein Training, stellt die Rolle
die Watt jedes Schritts selbst ein (ERG). Die Fahrt wird ohne GPS aufgezeichnet.

## Entschieden

- **Möglichst viele Rollen.** Das geht nur über Bluetooth. ANT+ ist ein eigener Funkstandard,
  den iPhones, die meisten Android-Handys und Browser nicht empfangen.
- **Training = Datei** (ZWO/ERG/MRC). Einmal geladen, bleibt sie im Konto gespeichert und
  lässt sich wieder auswählen.
- **ERG gehört zu Pro.** Verbinden, Training abspielen und aufzeichnen ist frei.
- **Alte Rollenfahrten von Strava** werden nicht nachträglich umgerechnet.

## Welche Rollen

| Protokoll | Rollen | Steuerbar |
| --- | --- | --- |
| FTMS (Bluetooth-Standard) | die meisten aktuellen | ja |
| Tacx FE-C über Bluetooth | ältere Tacx | ja |
| Wahoo (eigener Befehl) | ältere KICKR | ja |
| nur Leistung (Cycling Power) | einfache Rollen | nein, nur Anzeige |

Die Befehle stammen aus offenen Projekten (pycycling, GoldenCheetah, qdomyos-zwift), nicht aus
den Spezifikationen selbst. Bei der Tacx-Prüfsumme widersprechen sie sich; wir nehmen XOR samt
Sync-Byte, wie GoldenCheetah und qdomyos-zwift.

## Phase 1: Fahrt drinnen (gebaut)

- Seite „Rollentrainer“ im Menü (`menue/rolle`): verbinden, drinnen/draußen, Direktantrieb
  oder Hinterrad auf der Rolle.
- Drinnen ist GPS aus. Tempo und Strecke kommen von der Rolle, Auto-Pause vom Treten.
- Ein eigener Leistungsmesser hat Vorrang vor den Watt der Rolle.
- Backend: `Ride.indoor` (`direct` | `wheel_on`, leer = draußen). Keine Position, also auch kein
  Wetter und kein Wohnort. Aero-Auswertung lässt diese Fahrten aus.

## Phase 2: Rolle folgt dem Training (gebaut)

- Vorgabe steigt nach dem Antreten in 8 s von 50 auf 100 %.
- Rolle lässt los bei Pause, freiem Schritt, Trainingsende und wenn man aufhört zu treten. Sonst
  stünde man beim Antreten vor einer Wand.
- ±5 % während der Fahrt.
- Der Start fragt „Auf der Rolle“ oder „Draußen“, wenn noch keine Rolle verbunden ist. Auf der
  Rolle fragt die App nie nach dem Standort.
- Auf der Rolle fehlt alles von draußen: Karte, Routen, Wind, Wetter, Höhe, Aero, Klingel.
- Reißt die Verbindung ab, versucht die App achtmal, sie wieder aufzubauen. Klappt das nicht,
  pausiert die Fahrt samt Training, und oben steht ein großer Knopf „Rolle verbinden“.
- Nach einem Neuladen läuft das Training an derselben Stelle weiter. Die Rolle muss man selbst
  wieder verbinden.
- Trainings liegen im Konto (höchstens 50), mit Kopie auf dem Gerät für den Start ohne Netz.

## Phase 3: Verschleiß je Teil (gebaut)

| Teil | Direktantrieb | Hinterrad auf Rolle |
| --- | --- | --- |
| Kette, Kurbel, Tretlager, Schaltung, Cockpit, E-Antrieb | zählt | zählt |
| Kassette, Ritzel am Laufrad, Hinterreifen, Hinterrad | zählt nicht | zählt |
| Vorderrad, Bremsen, Federung samt Hinterbaulagern | zählt nicht | zählt nicht |

- Ein Rollen-km zählt voll. Für einen anderen Faktor fehlen Messwerte.
- Pflege folgt derselben Regel: „Kette ölen“ zählt, „Bremse entlüften“ nicht. Tage laufen immer.
- Das Rad zeigt alle km und den Anteil auf der Rolle.
- Strava-Fahrten mit Rollen-Kennzeichen (auch Zwift) kommen als Rollenfahrt herein, mit dem Aufbau
  aus den Radcomputer-Einstellungen, sonst Direktantrieb. Sie bekommen kein Wetter. Auf der
  Fahrt-Seite lässt sich „draußen / Direktantrieb / mit Hinterrad“ für jede Fahrt ändern.
- Schon importierte Fahrten bleiben „draußen“, bis man sie ändert.
- Die Kassette der Rolle ist bewusst kein eigenes Teil.

Die Regel steht im Backend in `app_maintenance/api/usage.py` (`IndoorWear`, `counts_indoor()`).

## Vor der Freigabe zu prüfen

- [ ] Eine echte Rolle mit FTMS: verbinden, Vorgabe, Loslassen, Abriss und Wiederverbinden
- [ ] Dasselbe auf dem iPhone (iPhone-App oder Bluefy, Safari kann kein Bluetooth) und in der
  Android-App
- [ ] Eine ältere Tacx- und eine ältere Wahoo-Rolle, falls verfügbar
- [ ] Strava zeigt die hochgeladene Fahrt als Rollenfahrt
