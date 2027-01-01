import SwiftUI

/// Während der Fahrt zwei Seiten: rechts die Anzeige, links die Tasten, wie in Apples Trainings-App.
struct RidePages: View {
    let face: Face
    @State private var page = Page.ride

    private enum Page { case keys, ride }

    init(face: Face) {
        self.face = face
        #if DEBUG
        if Demo.current?.keys == true { _page = State(initialValue: .keys) }
        #endif
    }

    var body: some View {
        TabView(selection: $page) {
            KeysView(face: face) { page = .ride }.tag(Page.keys)
            // Ohne Takt von außen merkte niemand, dass vom iPhone nichts mehr kommt.
            TimelineView(.periodic(from: .now, by: 5)) { time in
                RideView(face: face, now: time.date)
            }
            .tag(Page.ride)
        }
        .tabViewStyle(.page)
        // Abbiegen geht vor, auch wenn gerade die Tasten offen sind.
        .onChange(of: face.sign?.near == true) { if $0 { page = .ride } }
    }
}

struct RideView: View {
    let face: Face
    let now: Date
    @EnvironmentObject private var ride: Ride
    @Environment(\.isLuminanceReduced) private var dimmed

    private var lost: Bool { ride.isLost(at: now) }

    var body: some View {
        GeometryReader { space in
            let height = space.size.height
            if let sign = face.sign, sign.near, face.phase != .paused, !lost {
                turn(sign, height)
            } else {
                // Die Uhrzeit steht rechts oben, links daneben ist Platz für das Tempo.
                let beside = space.safeAreaInsets.top * 0.6
                numbers(height + beside)
                    .frame(height: height + beside)
                    .offset(y: -beside)
            }
        }
        .padding(.horizontal, 4)
    }

    private func turn(_ sign: Face.Sign, _ height: CGFloat) -> some View {
        VStack(spacing: height * 0.04) {
            SignView(sign: sign).frame(height: height * 0.44)
            Text(sign.text)
                .font(.digits(height * 0.15))
                .lineLimit(2)
                .minimumScaleFactor(0.7)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            HStack {
                Text(verbatim: "\(face.speed) \(face.speedUnit)")
                Spacer()
                pulse
            }
            .font(.digits(height * 0.13))
            .monospacedDigit()
            .foregroundStyle(Color.muted)
        }
        .accessibilityElement(children: .combine)
    }

    private func numbers(_ height: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(face.speed)
                    .font(.digits(height * 0.56))
                    .monospacedDigit()
                Text(face.speedUnit)
                    .font(.digits(height * 0.13))
                    .foregroundStyle(Color.muted)
                Spacer(minLength: 0)
            }
            .frame(height: height * 0.44)
            HStack(spacing: 6) {
                pulse
                Spacer(minLength: 4)
                Text(verbatim: "\(face.distance) \(face.distanceUnit)")
            }
            .font(.digits(height * 0.152))
            .monospacedDigit()
            .frame(maxHeight: .infinity)
            HStack(spacing: 6) {
                Text(dimmed ? calmTime : face.time)
                    .monospacedDigit()
                Spacer(minLength: 4)
                if let sign = face.sign, !lost {
                    CueArrow(kind: sign.kind).frame(width: height * 0.12, height: height * 0.12)
                    Text(sign.distance)
                }
            }
            .font(.digits(height * 0.152))
            .frame(maxHeight: .infinity)
            note(height * 0.11)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        // Wie am Lenker: voll, solange aufgezeichnet wird, sonst zurückgenommen.
        .foregroundStyle(face.phase == .running && !lost ? Color.white : .muted)
        .accessibilityElement(children: .combine)
    }

    private var pulse: some View {
        HStack(spacing: 4) {
            Image(systemName: "heart.fill").imageScale(.small).foregroundStyle(Color.muted)
            Text(ride.heart(at: now).map(String.init) ?? "--")
        }
        .accessibilityElement()
        .accessibilityLabel("Puls")
        .accessibilityValue(ride.heart(at: now).map(String.init) ?? "--")
    }

    /// Nur, was nicht normal ist.
    @ViewBuilder
    private func note(_ size: CGFloat) -> some View {
        Group {
            if lost {
                Label("Keine Verbindung", systemImage: "iphone.slash").foregroundStyle(Color.warn)
            } else if face.phase == .auto {
                Label("Auto-Pause", systemImage: "pause.fill").foregroundStyle(Color.hold)
            } else if face.phase == .paused {
                Label("Pausiert", systemImage: "pause.fill").foregroundStyle(Color.hold)
            }
        }
        .font(.label(size))
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Bei gesenktem Arm kommt nur alle zehn Sekunden ein neuer Stand, Sekunden wären falsch.
    private var calmTime: String {
        let parts = face.time.split(separator: ":")
        return parts.count == 3 ? "\(parts[0]):\(parts[1])" : "\(parts[0]) min"
    }
}
