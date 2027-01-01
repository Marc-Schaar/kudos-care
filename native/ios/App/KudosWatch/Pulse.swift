import Foundation
import HealthKit

/// Misst den Puls. Dafür läuft auf der Uhr ein Training: nur damit misst sie ständig, bleibt bei
/// gesenktem Arm wach und darf tippen.
@MainActor
final class Pulse: NSObject {
    var onBeat: ((Int, Date) -> Void)?
    var measuring: Bool { session != nil }

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var starting = false
    private var stopping = false
    private var keep = true
    /// Verboten, oder eine andere App hat das Training übernommen: für diese Fahrt Ruhe geben. Sonst
    /// nähme eine App der anderen jede Sekunde das Training weg.
    private var gaveUp = false

    private static let written: Set<HKSampleType> = [
        HKObjectType.workoutType(), HKQuantityType(.activeEnergyBurned), HKQuantityType(.distanceCycling)
    ]
    private static let read: Set<HKObjectType> = [
        HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned),
        HKQuantityType(.distanceCycling)
    ]

    /// Fragt beim ersten Mal nach der Erlaubnis, danach geschieht nichts mehr.
    func ask() async {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        try? await store.requestAuthorization(toShare: Self.written, read: Self.read)
    }

    func begin(indoor: Bool) async {
        if let session {
            if session.state == .paused { session.resume() }
            return
        }
        guard !starting, !gaveUp, HKHealthStore.isHealthDataAvailable() else { return }
        starting = true
        defer { starting = false }
        await ask()

        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .cycling
        configuration.locationType = indoor ? .indoor : .outdoor
        do {
            let session = try HKWorkoutSession(healthStore: store, configuration: configuration)
            attach(session, configuration)
            let now = Date()
            session.startActivity(with: now)
            try await builder?.beginCollection(at: now)
        } catch {
            gaveUp = true
            let failed = session
            session = nil
            builder = nil
            failed?.end()
        }
    }

    func pause() {
        if session?.state == .running { session?.pause() }
    }

    /// Die Fahrt ist zu Ende. Nur geöffnet und nicht gefahren: davon bleibt nichts in Apple Health.
    func end(keep: Bool) {
        gaveUp = false
        guard let session, let builder, !stopping else { return }
        stopping = true
        self.keep = keep && builder.elapsedTime > 60
        session.stopActivity(with: Date())
    }

    /// Die App war abgestürzt, das Training lief weiter.
    func recover() async {
        guard session == nil, let found = try? await store.recoverActiveWorkoutSession() else { return }
        attach(found, found.workoutConfiguration)
    }

    private func attach(_ session: HKWorkoutSession, _ configuration: HKWorkoutConfiguration) {
        let builder = session.associatedWorkoutBuilder()
        builder.dataSource = HKLiveWorkoutDataSource(
            healthStore: store, workoutConfiguration: configuration)
        session.delegate = self
        builder.delegate = self
        self.session = session
        self.builder = builder
    }

    private func finish(_ ended: HKWorkoutSession, at date: Date) async {
        guard ended === session, let builder else { return }
        // Nicht von hier beendet: eine andere App misst jetzt.
        if !stopping { gaveUp = true }
        let keep = self.keep
        session = nil
        self.builder = nil
        stopping = false
        self.keep = true
        try? await builder.endCollection(at: date)
        if keep {
            _ = try? await builder.finishWorkout()
        } else {
            builder.discardWorkout()
        }
        ended.end()
    }
}

extension Pulse: HKWorkoutSessionDelegate {
    nonisolated func workoutSession(
        _ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
        from fromState: HKWorkoutSessionState, date: Date
    ) {
        guard toState == .stopped || toState == .ended else { return }
        Task { @MainActor in await self.finish(workoutSession, at: date) }
    }

    nonisolated func workoutSession(
        _ workoutSession: HKWorkoutSession, didFailWithError error: Error
    ) {
        Task { @MainActor in await self.finish(workoutSession, at: Date()) }
    }
}

extension Pulse: HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(
        _ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>
    ) {
        let heartRate = HKQuantityType(.heartRate)
        guard collectedTypes.contains(heartRate),
              let statistics = workoutBuilder.statistics(for: heartRate),
              let quantity = statistics.mostRecentQuantity()
        else { return }
        let perMinute = HKUnit.count().unitDivided(by: .minute())
        let bpm = Int(quantity.doubleValue(for: perMinute).rounded())
        let at = statistics.mostRecentQuantityDateInterval()?.end ?? Date()
        Task { @MainActor in self.onBeat?(bpm, at) }
    }
}
