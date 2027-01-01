import HealthKit
import SwiftUI
import WatchKit

@main
struct KudosWatchApp: App {
    @WKApplicationDelegateAdaptor private var delegate: AppDelegate

    var body: some Scene {
        WindowGroup {
            RootView().environmentObject(Ride.shared)
        }
    }
}

@MainActor
final class AppDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() {
        Ride.shared.start()
    }

    /// Das iPhone hat die App geöffnet (`WatchPlugin.swift`).
    func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
        Ride.shared.wake(indoor: workoutConfiguration.locationType == .indoor)
    }

    func handleActiveWorkoutRecovery() {
        Ride.shared.recover()
    }
}

struct RootView: View {
    @EnvironmentObject private var ride: Ride
    @Environment(\.scenePhase) private var scene
    @Environment(\.isLuminanceReduced) private var dimmed

    var body: some View {
        Group {
            if let face = ride.face, face.phase.riding {
                RidePages(face: face)
            } else {
                ReadyView()
            }
        }
        // Nur wer hinsieht, bekommt jede Sekunde neue Zahlen. Das schont beide Akkus.
        .onChange(of: scene == .active && !dimmed) { ride.look($0) }
    }
}
