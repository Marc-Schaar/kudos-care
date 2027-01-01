import Foundation

/// Was der Radcomputer auf dem iPhone gerade zeigt. Zahlen und Hinweise kommen fertig geschrieben an,
/// damit Einheiten und Rundung auf beiden gleich sind. Gegenstück:
/// `src/app/features/app-radcomputer/core/watch-face.ts`, jede Änderung dort auch hier nachziehen.
struct Face: Codable, Equatable {
    enum Phase: String, Codable {
        case off, idle, running, auto, paused

        var riding: Bool { self != .off && self != .idle }
    }

    struct Sign: Codable, Equatable {
        enum Kind: String, Codable {
            case left, right, uturn, straight, roundabout, arrive
            case slightLeft = "slight-left"
            case slightRight = "slight-right"
            case sharpLeft = "sharp-left"
            case sharpRight = "sharp-right"
        }

        let kind: Kind
        /// Route verlassen.
        let off: Bool
        /// Nah genug, dass der Hinweis alles andere verdrängt.
        let near: Bool
        let distance: String
        let text: String
    }

    /// Wann das iPhone es abgeschickt hat, in Millisekunden.
    let at: Double
    let phase: Phase
    /// Beginn der Fahrt, zugleich ihre Kennung.
    let ride: Double?
    let canStart: Bool
    let indoor: Bool
    /// Die Fahrt danach auch in Apple Health sichern.
    let keep: Bool
    let time: String
    let speed: String
    let speedUnit: String
    let distance: String
    let distanceUnit: String
    let lap: Int
    /// Vom Pulsgurt am iPhone. Dann gilt dieser Wert, damit Uhr und Radcomputer dasselbe sagen.
    let heart: Int?
    let sign: Sign?
    let buzz: Buzz?

    /// Sekunden, seit das iPhone es abgeschickt hat.
    var age: TimeInterval { Date().timeIntervalSince1970 - at / 1000 }
}

/// Was am Handgelenk zu spüren ist, siehe `Haptics.swift`.
enum Buzz: String, Codable {
    case soon, left, right, ahead, arrive, off, back
}
