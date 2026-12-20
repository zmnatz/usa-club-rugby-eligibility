package clubrugby.core

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Short written and spoken answers, for shortcuts and the Assistant. Each says how old the
 *  data is, since a verdict is only as fresh as the last nightly run. */
object Summaries {
    private val dayFormat = DateTimeFormatter.ofPattern("MMM d", Locale.US)

    fun parse(time: String): Instant? = runCatching { Instant.parse(time) }.getOrNull()

    /** "Dec 19", from a published time. */
    fun asOf(generatedAt: String, zone: ZoneId = ZoneId.systemDefault()): String =
        parse(generatedAt)?.atZone(zone)?.format(dayFormat) ?: generatedAt

    /** One line for a player's verdict on a side. */
    fun verdictLine(verdict: Verdict, side: String): String {
        val matches = if (verdict.participation == 1) "1 match" else "${verdict.participation} matches"
        val detail = when (verdict.verdictStatus) {
            VerdictStatus.Ineligible -> verdict.reasons
            VerdictStatus.Doubtful -> verdict.doubts.ifEmpty { verdict.reasons }
            VerdictStatus.Caution -> verdict.cautions
            VerdictStatus.OnTrack -> verdict.pending
            VerdictStatus.Eligible, VerdictStatus.Unknown -> emptyList()
        }
        val line = "$side: ${verdict.verdictStatus.title} ($matches)"
        return detail.firstOrNull()?.let { "$line: $it" } ?: line
    }

    fun player(profile: ClubRugby.PlayerProfile, zone: ZoneId = ZoneId.systemDefault()): String {
        val header = "${profile.name}, as of ${asOf(profile.generatedAt, zone)}"
        if (profile.clubs.isEmpty()) return "$header: no verdicts this season."
        val clubs = profile.clubs.joinToString(" ") { club ->
            "${club.club.name}. " + club.sides.joinToString(". ") { verdictLine(it.verdict, it.label) }
        }
        return "$header. $clubs"
    }

    fun club(name: String, file: VerdictsFile, status: VerdictStatus? = null, zone: ZoneId = ZoneId.systemDefault()): String {
        val header = "$name, as of ${asOf(file.generatedAt, zone)}"
        if (file.sides.isEmpty()) return "$header: no sides match."
        val sides = file.sides.joinToString(" ") { side ->
            if (status != null) {
                val names = side.players.map { it.name }
                val list = if (names.isEmpty()) "none" else names.take(10).joinToString(", ")
                val more = if (names.size > 10) " and ${names.size - 10} more" else ""
                "${side.label} ${status.title.lowercase(Locale.US)}: $list$more."
            } else {
                val s = side.summary
                "${side.label}: ${s.eligible} of ${s.total} eligible, ${s.total - s.eligible} ineligible, ${s.caution} in caution."
            }
        }
        return "$header. $sides"
    }
}
