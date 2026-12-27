package com.matanjerbi.runningcoach

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.time.*
import kotlin.reflect.KClass

/** קריאה בלבד מ-Health Connect (לשם Garmin Connect מעביר את הנתונים). */
object HealthReader {
    @JvmField val PERMS: Set<String> = setOf(
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(RestingHeartRateRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class))

    fun interface Done { fun call(json: String) }

    @JvmStatic fun available(c: Context) = HealthConnectClient.getSdkStatus(c) == HealthConnectClient.SDK_AVAILABLE

    private suspend fun <T : Record> all(cl: HealthConnectClient, k: KClass<T>, from: Instant, to: Instant): List<T> {
        val out = ArrayList<T>(); var token: String? = null
        do {
            val r = cl.readRecords(ReadRecordsRequest(k, TimeRangeFilter.between(from, to), pageSize = 1000, pageToken = token))
            out.addAll(r.records); token = r.pageToken
        } while (token != null && out.size < 20000)
        return out
    }

    @JvmStatic fun read(c: Context, done: Done) {
        CoroutineScope(Dispatchers.IO).launch {
            val o = JSONObject()
            try {
                if (!available(c)) o.put("error", "unavailable") else {
                    val cl = HealthConnectClient.getOrCreate(c)
                    val ok = cl.permissionController.getGrantedPermissions()
                    fun can(k: KClass<out Record>) = ok.contains(HealthPermission.getReadPermission(k))
                    val z = ZoneId.systemDefault(); val now = Instant.now(); val today = LocalDate.now(z)
                    val from = today.minusDays(7).atStartOfDay(z).toInstant()
                    if (ok.isEmpty()) o.put("error", "noperm")
                    val sleeps = if (can(SleepSessionRecord::class)) all(cl, SleepSessionRecord::class, from, now) else emptyList()
                    // לילה אחרון: כל קטעי השינה שהסתיימו ב-18 השעות האחרונות, בלי זמני ערות
                    val last = sleeps.filter { it.endTime.isAfter(now.minusSeconds(18 * 3600)) }
                    if (last.isNotEmpty()) o.put("sleepMin", last.maxOf { s ->
                        val awake = s.stages.filter { it.stage == SleepSessionRecord.STAGE_TYPE_AWAKE || it.stage == SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED }.sumOf { Duration.between(it.startTime, it.endTime).toMinutes() }
                        Duration.between(s.startTime, s.endTime).toMinutes() - awake
                    })
                    var rest: Double? = null
                    if (can(RestingHeartRateRecord::class)) all(cl, RestingHeartRateRecord::class, from, now).map { it.beatsPerMinute.toDouble() }.sorted().let { if (it.isNotEmpty()) rest = it[it.size / 2] }
                    if (can(HeartRateRecord::class)) {
                        val days = HashMap<LocalDate, ArrayList<Long>>()
                        for (r in all(cl, HeartRateRecord::class, from, now)) for (s in r.samples) days.getOrPut(s.time.atZone(z).toLocalDate()) { ArrayList() }.add(s.beatsPerMinute)
                        val lows = JSONArray(); val v = ArrayList<Double>()
                        for ((d, l) in days.toSortedMap()) if (l.size >= 60) { l.sort(); val x = l[l.size / 20].toDouble(); v.add(x); lows.put(JSONObject().put("d", d.toString()).put("v", x)) }
                        o.put("lows", lows)
                        if (rest == null && v.isNotEmpty()) { v.sort(); rest = v[v.size / 2]; o.put("restEstimated", true) }
                    }
                    rest?.let { o.put("rest", Math.round(it)) }
                    if (can(StepsRecord::class)) o.put("steps", cl.aggregate(androidx.health.connect.client.request.AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(today.atStartOfDay(z).toInstant(), now)))[StepsRecord.COUNT_TOTAL] ?: 0L)
                    if (can(WeightRecord::class)) all(cl, WeightRecord::class, now.minusSeconds(29L * 86400), now).maxByOrNull { it.time }?.let { o.put("weight", Math.round(it.weight.inKilograms * 10) / 10.0) }
                    if (can(ExerciseSessionRecord::class)) {
                        val a = JSONArray()
                        for (e in all(cl, ExerciseSessionRecord::class, from, now)) a.put(JSONObject().put("t", e.startTime.toEpochMilli()).put("min", Duration.between(e.startTime, e.endTime).toMinutes()).put("type", e.exerciseType).put("title", e.title ?: ""))
                        o.put("workouts", a)
                    }
                }
            } catch (e: Exception) { o.put("error", e.message ?: "error") }
            done.call(o.toString())
        }
    }
}
