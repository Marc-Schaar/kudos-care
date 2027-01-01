import Capacitor
import HealthKit
import WatchConnectivity

/// Der Draht zu Kudos Care auf der Apple Watch (`KudosWatch/`). Trägt JSON hin und her; was darin
/// steht, wissen nur die beiden Enden. Beschreibung: `src/app/core/native/watch.ts`.
@objc(WatchPlugin)
public class WatchPlugin: CAPPlugin, CAPBridgedPlugin, WCSessionDelegate {
    public let identifier = "WatchPlugin"
    public let jsName = "Watch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    /// Auf dem iPad gibt es keine Uhr.
    private let session: WCSession? = WCSession.isSupported() ? WCSession.default : nil

    override public func load() {
        session?.delegate = self
        session?.activate()
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(state())
    }

    /// Öffnet die Uhr-App. Als Training, denn nur so darf sie bei gesenktem Arm wach bleiben.
    @objc func open(_ call: CAPPluginCall) {
        guard session?.isWatchAppInstalled == true, HKHealthStore.isHealthDataAvailable() else {
            call.reject("Keine Uhr.")
            return
        }
        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .cycling
        configuration.locationType = call.getBool("indoor") == true ? .indoor : .outdoor
        store.startWatchApp(with: configuration) { opened, error in
            if opened {
                call.resolve()
            } else {
                call.reject(error?.localizedDescription ?? "Die Uhr antwortet nicht.")
            }
        }
    }

    @objc func send(_ call: CAPPluginCall) {
        guard let session, session.activationState == .activated, let json = call.getString("json")
        else {
            call.reject("Keine Uhr.")
            return
        }
        let content = ["json": json]
        let lasting = call.getBool("lasting") == true
        var kept = false
        if lasting {
            do {
                try session.updateApplicationContext(content)
                kept = true
            } catch {
                CAPLog.print("WatchPlugin: \(error.localizedDescription)")
            }
        }
        guard session.isReachable else {
            if kept { call.resolve() } else { call.reject("Die Uhr hört nicht zu.") }
            return
        }
        // Ohne Antwort von der Uhr gibt es bei Erfolg keine Nachricht, also gilt es als angekommen.
        session.sendMessage(content, replyHandler: nil) { error in
            CAPLog.print("WatchPlugin: \(error.localizedDescription)")
        }
        call.resolve()
    }

    private func state() -> [String: Any] {
        let active = session?.activationState == .activated ? session : nil
        return [
            "paired": active?.isPaired ?? false,
            "installed": active?.isWatchAppInstalled ?? false,
            "reachable": active?.isReachable ?? false
        ]
    }

    private func tellState() {
        notifyListeners("state", data: state())
    }

    // MARK: - WCSessionDelegate

    public func session(
        _ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
        error: Error?
    ) {
        tellState()
    }

    public func sessionWatchStateDidChange(_ session: WCSession) {
        tellState()
    }

    public func sessionReachabilityDidChange(_ session: WCSession) {
        tellState()
    }

    public func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        guard let json = message["json"] as? String else { return }
        notifyListeners("message", data: ["json": json])
    }

    public func sessionDidBecomeInactive(_ session: WCSession) {}

    /// Andere Uhr am Arm: mit der neuen verbinden.
    public func sessionDidDeactivate(_ session: WCSession) {
        session.activate()
    }
}
