import SwiftUI

/// Pause und Runde. Beenden und speichern geht nur am iPhone: dort stehen Name, Rad und Ergebnis.
struct KeysView: View {
    let face: Face
    let onDone: () -> Void
    @EnvironmentObject private var ride: Ride

    var body: some View {
        TimelineView(.periodic(from: .now, by: 5)) { time in
            VStack(spacing: 8) {
                if ride.isLost(at: time.date) {
                    Text("Keine Verbindung zum iPhone. Die Fahrt läuft dort weiter.")
                        .font(.label(18))
                        .multilineTextAlignment(.center)
                        .minimumScaleFactor(0.7)
                        .frame(maxHeight: .infinity)
                    Button("Uhr beenden") { ride.stopAlone() }
                        .buttonStyle(KeyStyle())
                        .frame(maxHeight: 56)
                } else if face.phase == .paused {
                    Button("Weiter") { ride.tap(.resume) }.buttonStyle(KeyStyle(main: true))
                    hint("Beenden und speichern am iPhone")
                } else {
                    Button("Pause") { ride.tap(.pause) }.buttonStyle(KeyStyle(main: true))
                    Button("Runde \(face.lap + 1)") { ride.tap(.lap) }.buttonStyle(KeyStyle())
                    if ride.unanswered { hint("Das iPhone antwortet nicht") }
                }
            }
        }
        .disabled(ride.waiting != nil)
        .padding(.horizontal, 4)
        .padding(.bottom, 8)
        // Nach „Weiter“ und „Runde“ will man wieder die Fahrt sehen, nach „Pause“ die Taste „Weiter“.
        .onChange(of: face.phase) { if $0 == .running { onDone() } }
        .onChange(of: face.lap) { _ in onDone() }
    }

    private func hint(_ text: LocalizedStringKey) -> some View {
        Text(ride.unanswered ? "Das iPhone antwortet nicht" : text)
            .font(.label(16))
            .foregroundStyle(ride.unanswered ? Color.warn : .muted)
            .multilineTextAlignment(.center)
            .lineLimit(2)
            .minimumScaleFactor(0.7)
    }
}
