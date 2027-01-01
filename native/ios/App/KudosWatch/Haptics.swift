import WatchKit

/// Tippen am Handgelenk. Links und rechts unterscheiden sich im Takt, nicht in der Stärke: den Takt
/// spürt man auch auf Kopfsteinpflaster. Die Seite „Apple Watch“ im Radcomputer erklärt ihn und lässt
/// ihn ausprobieren (`menu/watch-page.ts`, dort mit ändern).
@MainActor
enum Haptics {
    private struct Beat {
        let type: WKHapticType
        /// Millisekunden bis zum nächsten.
        let rest: Int
    }

    private static var playing: Task<Void, Never>?

    static func play(_ buzz: Buzz) {
        playing?.cancel()
        playing = Task {
            for beat in beats(of: buzz) {
                WKInterfaceDevice.current().play(beat.type)
                try? await Task.sleep(for: .milliseconds(beat.rest))
                if Task.isCancelled { return }
            }
        }
    }

    private static func beats(of buzz: Buzz) -> [Beat] {
        switch buzz {
        case .soon:
            return [Beat(type: .start, rest: 0)]
        case .left:
            let pair = [Beat(type: .start, rest: 220), Beat(type: .start, rest: 650)]
            return pair + pair + pair
        case .right:
            return Array(repeating: Beat(type: .start, rest: 420), count: 6)
        case .ahead:
            return [Beat(type: .directionUp, rest: 0)]
        case .arrive:
            return [Beat(type: .success, rest: 0)]
        case .off:
            return [Beat(type: .failure, rest: 700), Beat(type: .failure, rest: 0)]
        case .back:
            return [Beat(type: .success, rest: 0)]
        }
    }
}
