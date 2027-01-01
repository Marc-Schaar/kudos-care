import Foundation
import WatchConnectivity

/// Der Draht zum iPhone. Trägt JSON hin und her, mehr weiß er nicht.
final class Phone: NSObject, WCSessionDelegate {
    /// `live`: eben erst abgeschickt. Sonst lag es beim System, bis die App wieder aufging.
    var onFace: (@MainActor (Face, _ live: Bool) -> Void)?
    /// Das iPhone ist (wieder) in Reichweite.
    var onReach: (@MainActor () -> Void)?

    private var session: WCSession { .default }

    func start() {
        session.delegate = self
        session.activate()
    }

    func say(_ word: [String: Any], failed: (@MainActor () -> Void)? = nil) {
        guard session.activationState == .activated, session.isReachable,
              let data = try? JSONSerialization.data(withJSONObject: word),
              let json = String(data: data, encoding: .utf8)
        else {
            Task { @MainActor in failed?() }
            return
        }
        session.sendMessage(["json": json], replyHandler: nil) { _ in
            Task { @MainActor in failed?() }
        }
    }

    private func hear(_ content: [String: Any], live: Bool) {
        guard let json = content["json"] as? String,
              let face = try? JSONDecoder().decode(Face.self, from: Data(json.utf8))
        else { return }
        Task { @MainActor in self.onFace?(face, live) }
    }

    // MARK: - WCSessionDelegate

    func session(
        _ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
        error: Error?
    ) {
        guard activationState == .activated else { return }
        hear(session.receivedApplicationContext, live: false)
        if session.isReachable { Task { @MainActor in self.onReach?() } }
    }

    func sessionReachabilityDidChange(_ session: WCSession) {
        if session.isReachable { Task { @MainActor in self.onReach?() } }
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        hear(message, live: true)
    }

    func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
        hear(context, live: false)
    }
}
