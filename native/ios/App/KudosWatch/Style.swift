import SwiftUI

/// Dieselben Farben wie im Radcomputer bei Nacht (`radcomputer.css`), jede mit genau einer Aufgabe.
extension Color {
    /// Limettenschild: die eine Hauptaktion.
    static let plate = Color(red: 0.784, green: 0.941, blue: 0.376)
    static let plateInk = Color(red: 0.055, green: 0.059, blue: 0.067)
    static let key = Color(red: 0.137, green: 0.149, blue: 0.173)
    static let muted = Color(red: 0.663, green: 0.682, blue: 0.725)
    /// Pausiert.
    static let hold = Color(red: 0.961, green: 0.62, blue: 0.043)
    /// Route verlassen, kein iPhone.
    static let warn = Color(red: 1, green: 0.42, blue: 0.51)
}

extension Font {
    /// Barlow Condensed wie am Lenker. Feste Größe: die Ziffern füllen schon aus, was da ist.
    static func digits(_ size: CGFloat) -> Font {
        .custom("BarlowCondensed-SemiBold", fixedSize: size)
    }

    /// Für Sätze und Tasten. Wächst mit der Schriftgröße, die auf der Uhr eingestellt ist.
    static func label(_ size: CGFloat) -> Font {
        .custom("BarlowCondensed-Bold", size: size, relativeTo: .body)
    }
}

struct KeyStyle: ButtonStyle {
    var main = false
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.label(24))
            .textCase(.uppercase)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 50, maxHeight: .infinity)
            .foregroundStyle(main ? Color.plateInk : .white)
            .background(
                main ? Color.plate : .key, in: RoundedRectangle(cornerRadius: 14, style: .continuous)
            )
            .opacity(configuration.isPressed ? 0.7 : enabled ? 1 : 0.5)
    }
}
