package com.marcschaar.kudoscare

import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.contracts.ExerciseRouteRequestContract
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseRoute
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Radfahrten aus Health Connect: wann, wie weit und, wenn freigegeben, wo. Gelesen wird nur, nichts
 * geschrieben, und keine Gesundheitswerte wie Puls oder Gewicht. Gegenstück auf dem iPhone:
 * `HealthPlugin.swift`, gemeinsame Beschreibung: `src/app/core/native/health.ts`.
 */
@CapacitorPlugin(name = "Health")
class HealthPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val client by lazy { HealthConnectClient.getOrCreate(context) }

    private lateinit var permissionWindow: ActivityResultLauncher<Set<String>>
    private lateinit var routeWindow: ActivityResultLauncher<String>

    /** Wartet auf das Fenster, das gerade offen ist. Nur auf dem Main-Thread anfassen. */
    private var waiting: PluginCall? = null

    override fun load() {
        permissionWindow = bridge.registerForActivityResult(
            PermissionController.createRequestPermissionResultContract()
        ) { closed() }
        routeWindow =
            bridge.registerForActivityResult(ExerciseRouteRequestContract()) { closed() }
    }

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }

    /** `update`: Health Connect fehlt (bis Android 13 eine eigene App) oder ist zu alt. */
    @PluginMethod
    fun status(call: PluginCall) = answer(call) { state() }

    @PluginMethod
    fun connect(call: PluginCall) = answer(call) {
        if (available() != YES) return@answer state()
        val wanted = buildSet {
            add(READ_EXERCISE)
            add(READ_DISTANCE)
            // Sonst gibt es nur die letzten 30 Tage vor der Freigabe. Ältere Versionen kennen die
            // Berechtigung nicht, und was sie nicht kennen, darf man nicht verlangen.
            if (canReadHistory()) add(HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY)
        }
        if (granted().containsAll(wanted)) return@answer state()
        ask(call) { permissionWindow.launch(wanted) }
    }

    /**
     * Fragt nach der Strecke dieser Fahrt. Im selben Fenster lassen sich alle freigeben, und nur dort:
     * READ_EXERCISE_ROUTES kann keine App selbst verlangen.
     */
    @PluginMethod
    fun allowRoutes(call: PluginCall) = answer(call) {
        val id = requireNotNull(call.getString("id"))
        ask(call) { routeWindow.launch(id) }
    }

    @PluginMethod
    fun rides(call: PluginCall) = answer(call) {
        val since = Instant.ofEpochMilli(call.getLong("since") ?: 0L)
        val rides = JSArray()
        var page: String? = null
        do {
            val answer = client.readRecords(
                ReadRecordsRequest(
                    recordType = ExerciseSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.after(since),
                    pageToken = page
                )
            )
            answer.records.filter { it.exerciseType in CYCLING }.forEach { rides.put(describe(it)) }
            page = answer.pageToken
        } while (!page.isNullOrEmpty())
        JSObject().put("rides", rides)
    }

    /** `ask`: es gibt eine Strecke, aber sie ist nicht freigegeben. */
    @PluginMethod
    fun route(call: PluginCall) = answer(call) {
        val id = requireNotNull(call.getString("id"))
        val session = client.readRecord(ExerciseSessionRecord::class, id).record
        when (val result = session.exerciseRouteResult) {
            is ExerciseRouteResult.Data ->
                JSObject().put("state", "ok").put("points", points(result.exerciseRoute))
            is ExerciseRouteResult.ConsentRequired ->
                JSObject().put("state", "ask").put("points", JSArray())
            else -> JSObject().put("state", "none").put("points", JSArray())
        }
    }

    // ── Lesen ────────────────────────────────────────────────────────────────

    private suspend fun describe(session: ExerciseSessionRecord): JSObject {
        // Nur aus der App, die die Fahrt geschrieben hat: sonst zählen auch Schritte des Telefons.
        val sums = client.aggregate(
            AggregateRequest(
                metrics = setOf(
                    DistanceRecord.DISTANCE_TOTAL,
                    ExerciseSessionRecord.EXERCISE_DURATION_TOTAL
                ),
                timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime),
                dataOriginFilter = setOf(session.metadata.dataOrigin)
            )
        )
        val elapsed = session.endTime.epochSecond - session.startTime.epochSecond
        val active = sums[ExerciseSessionRecord.EXERCISE_DURATION_TOTAL]?.seconds ?: elapsed
        return JSObject()
            .put("id", session.metadata.id)
            .put("start", session.startTime.toEpochMilli())
            .put("end", session.endTime.toEpochMilli())
            .put("active", active)
            .put("meters", sums[DistanceRecord.DISTANCE_TOTAL]?.inMeters ?: 0.0)
            .put("title", session.title.orEmpty())
            .put("app", session.metadata.dataOrigin.packageName)
            .put(
                "indoor",
                session.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY
            )
            .put("route", session.exerciseRouteResult !is ExerciseRouteResult.NoData)
    }

    private fun points(route: ExerciseRoute) = JSArray().also { all ->
        route.route.forEach { at ->
            all.put(
                JSArray()
                    .put(at.time.toEpochMilli())
                    .put(at.latitude)
                    .put(at.longitude)
                    .put(at.altitude?.inMeters)
            )
        }
    }

    // ── Freigaben ────────────────────────────────────────────────────────────

    private fun available() = when (HealthConnectClient.getSdkStatus(context)) {
        HealthConnectClient.SDK_AVAILABLE -> YES
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
        else -> "no"
    }

    private suspend fun granted() = client.permissionController.getGrantedPermissions()

    private fun canReadHistory() =
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    private suspend fun state(): JSObject {
        val available = available()
        val granted = if (available == YES) granted() else emptySet()
        return JSObject()
            .put("available", available)
            .put("allowed", granted.contains(READ_EXERCISE))
            .put(
                "history",
                granted.contains(HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY)
            )
    }

    /** Öffnet ein Fenster von Health Connect. Geantwortet wird, wenn es zu ist: `closed()`. */
    private suspend fun ask(call: PluginCall, open: () -> Unit): JSObject? =
        withContext(Dispatchers.Main) {
            check(waiting == null) { "Es ist schon ein Fenster offen." }
            waiting = call
            try {
                open()
            } catch (error: Exception) {
                waiting = null
                throw error
            }
            null
        }

    private fun closed() {
        val call = waiting ?: return
        waiting = null
        answer(call) { state() }
    }

    /** `null` heißt: die Antwort kommt später. */
    private fun answer(call: PluginCall, work: suspend () -> JSObject?) {
        scope.launch {
            try {
                work()?.let { call.resolve(it) }
            } catch (stopped: CancellationException) {
                throw stopped
            } catch (error: Exception) {
                call.reject(error.message ?: error.toString(), if (isBusy(error)) "BUSY" else null)
            }
        }
    }

    /** Health Connect begrenzt, wie oft eine App in einer Viertelstunde lesen darf. */
    private fun isBusy(error: Throwable): Boolean =
        generateSequence(error) { it.cause }.any {
            val message = it.message.orEmpty()
            message.contains("quota", ignoreCase = true) ||
                message.contains("rate limit", ignoreCase = true)
        }

    private companion object {
        const val YES = "yes"
        val READ_EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
        val READ_DISTANCE = HealthPermission.getReadPermission(DistanceRecord::class)
        val CYCLING = setOf(
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY
        )
    }
}
