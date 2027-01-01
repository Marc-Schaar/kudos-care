import SwiftUI

/// Vor der Fahrt: starten, oder sagen, was dafür am iPhone fehlt.
struct ReadyView: View {
    @EnvironmentObject private var ride: Ride

    var body: some View {
        TimelineView(.periodic(from: .now, by: 5)) { time in
            VStack(spacing: 10) {
                if let face = ride.face, face.phase == .idle, !ride.isLost(at: time.date) {
                    if face.canStart {
                        Text("Bereit")
                            .font(.label(30))
                            .textCase(.uppercase)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Button("Start") { ride.tap(.start) }
                            .buttonStyle(KeyStyle(main: true))
                            .disabled(ride.waiting != nil)
                        if ride.unanswered {
                            sentence("Das iPhone antwortet nicht").foregroundStyle(Color.warn)
                        }
                    } else {
                        title("Am iPhone starten")
                        sentence("Dort wartet ein Training und fragt, wo du fährst.")
                            .foregroundStyle(Color.muted)
                    }
                } else {
                    title("Öffne am iPhone den Radcomputer")
                    sentence("Dann zeigt die Uhr deine Fahrt, misst den Puls und tippt dich vor dem Abbiegen an.")
                        .foregroundStyle(Color.muted)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
        .padding(.horizontal, 6)
        .task { await ride.ask() }
    }

    private func title(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .font(.label(25))
            .textCase(.uppercase)
            .minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func sentence(_ text: LocalizedStringKey) -> some View {
        Text(text)
            .font(.label(17))
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}
