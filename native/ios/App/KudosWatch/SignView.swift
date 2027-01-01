import SwiftUI

/// Abbiegehinweis als Radwegweiser, wie am Lenker (`nav/cue-sign.ts`): die Spitze zeigt dorthin, wo es
/// hingeht, geradeaus, Kreisel und Ziel bleiben rechteckig. Route verlassen: dasselbe Schild in Rot.
struct SignView: View {
    let sign: Face.Sign

    var body: some View {
        GeometryReader { space in
            let height = space.size.height
            let shape = Signpost(side: sign.kind.side, tip: height * 0.34)
            HStack(spacing: height * 0.08) {
                CueArrow(kind: sign.kind)
                    .frame(width: height * 0.56, height: height * 0.56)
                Text(sign.distance)
                    .font(.digits(height * 0.56))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
            }
            .padding(.leading, sign.kind.side == .left ? height * 0.32 : height * 0.14)
            .padding(.trailing, sign.kind.side == .right ? height * 0.32 : height * 0.14)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .foregroundStyle(.black)
            .background {
                shape.fill(sign.off ? Color.warn : .white)
                shape.inset(by: 4).stroke(.black, lineWidth: 1.5)
            }
        }
    }
}

enum Side { case left, right, none }

extension Face.Sign.Kind {
    var side: Side {
        switch self {
        case .left, .slightLeft, .sharpLeft: return .left
        case .right, .slightRight, .sharpRight: return .right
        case .uturn, .straight, .roundabout, .arrive: return .none
        }
    }

    /// Grad, 0 ist geradeaus.
    var turn: Double {
        switch self {
        case .left: return -90
        case .right: return 90
        case .slightLeft: return -45
        case .slightRight: return 45
        case .sharpLeft: return -135
        case .sharpRight: return 135
        case .uturn: return 180
        case .straight, .roundabout, .arrive: return 0
        }
    }
}

struct Signpost: InsettableShape {
    let side: Side
    let tip: CGFloat
    var inset: CGFloat = 0

    func inset(by amount: CGFloat) -> Signpost {
        var copy = self
        copy.inset += amount
        return copy
    }

    func path(in rect: CGRect) -> Path {
        let r = rect.insetBy(dx: inset, dy: inset)
        guard side != .none else { return Path(roundedRect: r, cornerRadius: max(0, 6 - inset)) }
        // Spitze rechts; für links gespiegelt.
        let x: (CGFloat) -> CGFloat = { side == .right ? r.minX + $0 : r.maxX - $0 }
        return Path { path in
            path.move(to: CGPoint(x: x(0), y: r.minY))
            path.addLine(to: CGPoint(x: x(r.width - tip), y: r.minY))
            path.addLine(to: CGPoint(x: x(r.width), y: r.midY))
            path.addLine(to: CGPoint(x: x(r.width - tip), y: r.maxY))
            path.addLine(to: CGPoint(x: x(0), y: r.maxY))
            path.closeSubpath()
        }
    }
}

/// Dieselben Zeichen wie `nav/cue-arrow.ts`, gezeichnet auf 48 × 48.
struct CueArrow: View {
    let kind: Face.Sign.Kind

    var body: some View {
        GeometryReader { space in
            let scale = min(space.size.width, space.size.height) / 48
            switch kind {
            case .arrive:
                circle(24, 24, 15, scale).stroke(lineWidth: 5 * scale)
                circle(24, 24, 6, scale).fill()
            case .roundabout:
                circle(24, 29, 11, scale).stroke(lineWidth: 5 * scale)
                polygon([(24, 3), (34, 15), (14, 15)], scale).fill()
            default:
                polygon([(24, 4), (40, 22), (30, 22), (30, 44), (18, 44), (18, 22), (8, 22)], scale)
                    .fill()
                    .frame(width: 48 * scale, height: 48 * scale)
                    .rotationEffect(.degrees(kind.turn))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func circle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ scale: CGFloat) -> Path {
        Path(ellipseIn: CGRect(
            x: (x - r) * scale, y: (y - r) * scale, width: 2 * r * scale, height: 2 * r * scale))
    }

    private func polygon(_ points: [(CGFloat, CGFloat)], _ scale: CGFloat) -> Path {
        Path { path in
            path.addLines(points.map { CGPoint(x: $0.0 * scale, y: $0.1 * scale) })
            path.closeSubpath()
        }
    }
}
