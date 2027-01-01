import Capacitor
import CoreLocation
import HealthKit

/// Radfahrten aus Apple Health: wann, wie weit und wo. Gelesen wird nur, nichts geschrieben, und
/// keine Gesundheitswerte wie Puls oder Gewicht. Gegenstück auf Android: `HealthPlugin.kt`, gemeinsame
/// Beschreibung: `src/app/core/native/health.ts`.
@objc(HealthPlugin)
public class HealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HealthPlugin"
    public let jsName = "Health"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rides", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "route", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private let cyclingDistance = HKQuantityType(.distanceCycling)
    private var readable: Set<HKObjectType> {
        [HKObjectType.workoutType(), HKSeriesType.workoutRoute(), cyclingDistance]
    }

    /// `allowed` heißt hier nur: gefragt wurde schon. Ob jemand abgelehnt hat, verrät iOS keiner App,
    /// dann ist die Liste einfach leer.
    @objc func status(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["available": "no", "allowed": false, "history": false])
            return
        }
        store.getRequestStatusForAuthorization(toShare: [], read: readable) { status, _ in
            call.resolve([
                "available": "yes", "allowed": status == .unnecessary, "history": true
            ])
        }
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["available": "no", "allowed": false, "history": false])
            return
        }
        store.requestAuthorization(toShare: nil, read: readable) { _, error in
            if let error = error {
                call.reject(error.localizedDescription)
            } else {
                call.resolve(["available": "yes", "allowed": true, "history": true])
            }
        }
    }

    @objc func rides(_ call: CAPPluginCall) {
        let since = Date(timeIntervalSince1970: (call.getDouble("since") ?? 0) / 1000)
        answer(call) { try await ["rides": self.rides(since: since)] }
    }

    @objc func route(_ call: CAPPluginCall) {
        guard let id = UUID(uuidString: call.getString("id") ?? "") else {
            call.reject("Unbekannte Fahrt.")
            return
        }
        answer(call) {
            let points = try await self.points(of: id)
            return ["state": points.isEmpty ? "none" : "ok", "points": points]
        }
    }

    // MARK: - Lesen

    private func rides(since: Date) async throws -> [[String: Any]] {
        let recent = HKQuery.predicateForSamples(withStart: since, end: nil)
        let cycling = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForWorkouts(with: .cycling), recent
        ])
        let workouts = try await HKSampleQueryDescriptor(
            predicates: [.workout(cycling)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        ).result(for: store)
        let routes = try await HKSampleQueryDescriptor(
            predicates: [.workoutRoute(recent)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        ).result(for: store)

        return workouts.filter { !isOurs($0) }.map { workout in
            [
                "id": workout.uuid.uuidString,
                "start": workout.startDate.timeIntervalSince1970 * 1000,
                "end": workout.endDate.timeIntervalSince1970 * 1000,
                "active": workout.duration,
                "meters": meters(of: workout),
                "title": "",
                "app": recorder(of: workout.sourceRevision),
                "indoor": workout.metadata?[HKMetadataKeyIndoorWorkout] as? Bool ?? false,
                // Aus der Zeit statt je Fahrt nachgefragt: bei tausend Fahrten wären das tausend Abfragen.
                "route": routes.contains {
                    $0.startDate < workout.endDate && $0.endDate > workout.startDate
                        && $0.sourceRevision.source == workout.sourceRevision.source
                }
            ]
        }
    }

    /// Was die eigene Uhr-App gesichert hat, liegt als Fahrt aus dem Radcomputer schon in Kudos Care.
    private func isOurs(_ workout: HKWorkout) -> Bool {
        guard let id = Bundle.main.bundleIdentifier else { return false }
        return workout.sourceRevision.source.bundleIdentifier.hasPrefix(id)
    }

    private func meters(of workout: HKWorkout) -> Double {
        let summed = workout.statistics(for: cyclingDistance)?.sumQuantity()
        return (summed ?? workout.totalDistance)?.doubleValue(for: .meter()) ?? 0
    }

    /// Bei Apples eigener Trainings-App heißt die Quelle wie das Gerät („Apple Watch von …“). Der
    /// Name gehört niemandem außer dem Besitzer, also steht dort nur, was es für ein Gerät war.
    private func recorder(of revision: HKSourceRevision) -> String {
        guard revision.source.bundleIdentifier.hasPrefix("com.apple.health") else {
            return revision.source.name
        }
        return revision.productType?.hasPrefix("Watch") == true ? "Apple Watch" : "iPhone"
    }

    private func points(of id: UUID) async throws -> [[Any]] {
        let found = try await HKSampleQueryDescriptor(
            predicates: [.workout(HKQuery.predicateForObject(with: id))],
            sortDescriptors: [],
            limit: 1
        ).result(for: store)
        guard let workout = found.first else { return [] }
        let routes = try await HKSampleQueryDescriptor(
            predicates: [.workoutRoute(HKQuery.predicateForObjects(from: workout))],
            sortDescriptors: [SortDescriptor(\.startDate)]
        ).result(for: store)

        var points: [[Any]] = []
        for route in routes {
            for try await location in HKWorkoutRouteQueryDescriptor(route).results(for: store)
            where location.horizontalAccuracy >= 0 {
                points.append([
                    location.timestamp.timeIntervalSince1970 * 1000,
                    location.coordinate.latitude,
                    location.coordinate.longitude,
                    location.verticalAccuracy > 0 ? location.altitude : NSNull()
                ])
            }
        }
        return points
    }

    private func answer(
        _ call: CAPPluginCall, _ work: @escaping () async throws -> [String: Any]
    ) {
        Task {
            do {
                call.resolve(try await work())
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }
}
