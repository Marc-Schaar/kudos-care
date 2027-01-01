#if DEBUG
import Foundation

/// Gestellte Zustände für Bilder aus dem Simulator: `-demo ride|turn|off|auto|paused|keys|lost|ready|phone`.
/// Der Workflow „iOS App“ macht sie. Im Store-Build fehlt diese Datei.
struct Demo {
    let face: Face?
    var bpm: Int? = 146
    var lost = false
    var keys = false

    static let current: Demo? = UserDefaults.standard.string(forKey: "demo").map(make)

    private static func make(_ name: String) -> Demo {
        switch name {
        case "turn":
            return Demo(face: face(sign: Face.Sign(
                kind: .left, off: false, near: true, distance: "120 m", text: "Links abbiegen")))
        case "off":
            return Demo(face: face(sign: Face.Sign(
                kind: .uturn, off: true, near: true, distance: "60 m", text: "Route verlassen")))
        case "auto": return Demo(face: face(.auto))
        case "paused": return Demo(face: face(.paused), keys: true)
        case "keys": return Demo(face: face(), keys: true)
        case "lost": return Demo(face: face(), lost: true)
        case "ready": return Demo(face: face(.idle))
        case "phone": return Demo(face: nil)
        default:
            return Demo(face: face(sign: Face.Sign(
                kind: .right, off: false, near: false, distance: "1,2 km", text: "Rechts abbiegen")))
        }
    }

    private static func face(_ phase: Face.Phase = .running, sign: Face.Sign? = nil) -> Face {
        Face(
            at: Date().timeIntervalSince1970 * 1000, phase: phase, ride: 1, canStart: true,
            indoor: false, keep: true, time: "1:24:08", speed: phase == .running ? "31" : "0",
            speedUnit: "km/h", distance: "38,4", distanceUnit: "km", lap: 2, heart: nil, sign: sign,
            buzz: nil)
    }
}
#endif
