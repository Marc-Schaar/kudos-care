import Foundation
import WatchKit

/// Die Fahrt, wie die Uhr sie kennt: aufgezeichnet wird auf dem iPhone, hier kommt an, was es zeigt.
/// Zurück gehen Puls und Tasten.
@MainActor
final class Ride: ObservableObject {
    static let shared = Ride()

    enum Command: String { case start, pause, resume, lap }

    @Published private(set) var face: Face?
    @Published private(set) var bpm: Int?
    /// Zuletzt vom iPhone gehört.
    @Published private(set) var heardAt = Date()
    /// Getippt, und das iPhone hat noch nicht geantwortet.
    @Published private(set) var waiting: Command?
    @Published private(set) var unanswered = false

    /// Das iPhone meldet sich mindestens alle zehn Sekunden.
    private static let lostAfter: TimeInterval = 25
    /// So lange hört man sonst nur nichts, wenn sein Akku leer oder die App beendet ist.
    private static let overAfter: TimeInterval = 30 * 60
    /// Später wäre man an der Abzweigung vorbei.
    private static let buzzWithin: TimeInterval = 4

    private let phone = Phone()
    private let pulse = Pulse()
    private var beatAt = Date.distantPast
    private var looking = true
    private var lapBefore = 0
    private var timeout: Task<Void, Never>?

    func start() {
        #if DEBUG
        if let demo = Demo.current {
            face = demo.face
            bpm = demo.bpm
            heardAt = demo.lost ? .distantPast : .distantFuture
            return
        }
        #endif
        phone.onFace = { [weak self] face, live in self?.show(face, live: live) }
        phone.onReach = { [weak self] in self?.hello() }
        pulse.onBeat = { [weak self] bpm, at in self?.beat(bpm, at) }
        phone.start()
        Task { await watchSilence() }
    }

    /// Das iPhone hat die App geöffnet, weil dort eine Fahrt beginnt.
    func wake(indoor: Bool) {
        heardAt = Date()
        hello()
        Task { await pulse.begin(indoor: indoor) }
    }

    func recover() {
        Task { await pulse.recover() }
    }

    /// Von Hand geöffnet: der beste Moment für die Frage nach dem Puls, unterwegs stört sie.
    func ask() async {
        #if DEBUG
        if Demo.current != nil { return }
        #endif
        await pulse.ask()
    }

    func isLost(at now: Date) -> Bool {
        now.timeIntervalSince(heardAt) > Self.lostAfter
    }

    /// Der Puls vom Gurt, sonst der eigene, solange er frisch ist.
    func heart(at now: Date) -> Int? {
        if let strap = face?.heart { return strap }
        return now.timeIntervalSince(beatAt) < 15 || Self.isDemo ? bpm : nil
    }

    func look(_ on: Bool) {
        looking = on
        phone.say(["kind": "look", "on": on])
    }

    func tap(_ command: Command) {
        guard waiting == nil else { return }
        waiting = command
        unanswered = false
        lapBefore = face?.lap ?? 0
        WKInterfaceDevice.current().play(.click)
        phone.say(["kind": "do", "command": command.rawValue]) { [weak self] in self?.giveUp() }
        timeout = Task { [weak self] in
            try? await Task.sleep(for: .seconds(4))
            if !Task.isCancelled { self?.giveUp() }
        }
    }

    /// Ohne iPhone in Reichweite: die Uhr hört auf zu messen, die Fahrt dort bleibt, wie sie ist.
    func stopAlone() {
        pulse.end(keep: face?.keep ?? true)
        face = nil
    }

    private static var isDemo: Bool {
        #if DEBUG
        return Demo.current != nil
        #else
        return false
        #endif
    }

    private func hello() {
        phone.say(["kind": "hello"])
        phone.say(["kind": "look", "on": looking])
    }

    private func beat(_ bpm: Int, _ at: Date) {
        self.bpm = bpm
        beatAt = at
        phone.say(["kind": "heart", "bpm": bpm, "at": at.timeIntervalSince1970 * 1000])
    }

    private func show(_ new: Face, live: Bool) {
        // Was beim System lag, ist nur als Ende der Fahrt noch etwas wert.
        guard new.at >= (face?.at ?? 0), live || new.age < 60 || !new.phase.riding else { return }
        let old = face
        face = new
        if live { heardAt = Date() }
        settle()

        if let ride = old?.ride, let next = new.ride, ride != next {
            // Das Ende der letzten Fahrt kam nie an.
            pulse.end(keep: new.keep)
        } else {
            switch new.phase {
            case .running, .auto: Task { await pulse.begin(indoor: new.indoor) }
            case .paused: pulse.pause()
            case .idle, .off: pulse.end(keep: new.keep)
            }
        }
        if live, let buzz = new.buzz, new.age < Self.buzzWithin { Haptics.play(buzz) }
    }

    private func settle() {
        guard let command = waiting, let face else { return }
        let done: Bool
        switch command {
        case .start, .resume: done = face.phase == .running || face.phase == .auto
        case .pause: done = face.phase == .paused
        case .lap: done = face.lap > lapBefore
        }
        guard done else { return }
        timeout?.cancel()
        waiting = nil
        WKInterfaceDevice.current().play(.success)
    }

    private func giveUp() {
        guard waiting != nil else { return }
        timeout?.cancel()
        waiting = nil
        unanswered = true
        WKInterfaceDevice.current().play(.failure)
    }

    /// Ein vergessenes Training leerte den Akku der Uhr.
    private func watchSilence() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(60))
            if pulse.measuring, Date().timeIntervalSince(heardAt) > Self.overAfter { stopAlone() }
        }
    }
}
