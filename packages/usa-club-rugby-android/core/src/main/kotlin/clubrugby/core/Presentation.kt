package clubrugby.core

import java.text.Normalizer
import java.time.LocalDate
import java.time.ZoneId

// What the screens show, decided without any view code: names, titles, groupings, sort
// order, filters and table columns. The iOS app has the same functions in
// `ClubRugbyKit/Presentation.swift`, and `presentation.json` in `packages/native-fixtures`
// holds the answers both must give, so the two apps lay out the same data the same way
// and only the controls differ. Keep the two files in step, function for function.

// Names

/** A team's name without its division suffix, e.g. "Chicago Griffins" for "Chicago Griffins
 *  MD1". Stacked suffixes come off too: "Buffalo MD3 2nd" becomes "Buffalo". */
fun shortName(team: String): String {
    val words = team.split(' ').filter { it.isNotEmpty() }.toMutableList()
    while (words.size > 1 && (words.last().any { it.isDigit() } || words.last() == "XV")) {
        words.removeAt(words.lastIndex)
    }
    return words.joinToString(" ")
}

/** A name's sort key by last name, then the whole name: "aguilar alan" for "Alan Aguilar". */
fun lastNameOrder(name: String): String {
    val words = name.split(' ').filter { it.isNotEmpty() }
    val last = words.lastOrNull() ?: return name
    return (listOf(last) + words.dropLast(1)).joinToString(" ").lowercase()
}

private val leadingYear = Regex("""^\s*(?:19|20)\d{2}(?:\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2}))?\s*[-–:]?\s*""")

/** A competition's name without any leading year or season, e.g. "2027 Midwest Men's D1" as
 *  "Midwest Men's D1", matching how the published list is sorted. */
fun competitionSortKey(name: String): String = leadingYear.replaceFirst(name, "").ifEmpty { name }

/** Names in the order a person expects: case blind, and numbers by value ("D2" before "D10"). */
val NaturalOrder: Comparator<String> = Comparator { a, b ->
    val x = chunks(a)
    val y = chunks(b)
    for (i in 0 until minOf(x.size, y.size)) {
        val left = x[i]
        val right = y[i]
        val order = if (left[0].isDigit() && right[0].isDigit()) {
            val l = left.trimStart('0').ifEmpty { "0" }
            val r = right.trimStart('0').ifEmpty { "0" }
            if (l.length != r.length) l.length.compareTo(r.length) else l.compareTo(r)
        } else {
            left.compareTo(right)
        }
        if (order != 0) return@Comparator order
    }
    x.size.compareTo(y.size)
}

private val digitRuns = Regex("""\d+|\D+""")

private fun chunks(text: String): List<String> =
    digitRuns.findAll(SearchText.normalize(text)).map { it.value }.toList()

// Search

/** Players are searched by name from this many letters, so one letter doesn't list everyone. */
const val PLAYER_SEARCH_MINIMUM = 2

/** The clubs matching what was typed, by name. */
fun searchedClubs(clubs: List<Club>, query: String): List<Club> =
    clubs.filter { query.isEmpty() || SearchText.score(it.name, query) != null }
        .sortedWith(compareBy(NaturalOrder) { it.name })

/** The competitions matching what was typed, sorted by name without its year. */
fun searchedCompetitions(competitions: List<CompetitionSummary>, query: String): List<CompetitionSummary> =
    competitions.filter { query.isEmpty() || SearchText.score(it.name, query) != null }
        .sortedWith(compareBy(NaturalOrder) { competitionSortKey(it.name) })

// Alphabetic index

/** The letter a list's section index files a sort key under: A to Z, or # for anything else. */
fun indexLetter(key: String): String {
    val first = key.take(1)
    val folded = Normalizer.normalize(first, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").uppercase()
    return if (folded.length == 1 && folded[0] in 'A'..'Z') folded else "#"
}

data class LetterRun<T>(val letter: String, val items: List<T>)

/** Items, already sorted, in runs by the index letter of their sort key, for a list's quick
 *  navigation. */
fun <T> lettered(items: List<T>, key: (T) -> String): List<LetterRun<T>> {
    val runs = mutableListOf<LetterRun<T>>()
    for (item in items) {
        val letter = indexLetter(key(item))
        val last = runs.lastOrNull()
        if (last?.letter == letter) runs[runs.lastIndex] = LetterRun(letter, last.items + item)
        else runs += LetterRun(letter, listOf(item))
    }
    return runs
}

// Dates

private val monthNames = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** "Oct 3". */
fun dayLabel(day: LocalDate): String = "${monthNames[day.monthValue - 1]} ${day.dayOfMonth}"

/** The day a fixture is played, in [zone]. */
fun Fixture.day(zone: ZoneId = ZoneId.systemDefault()): LocalDate? = instant?.atZone(zone)?.toLocalDate()

/** A round's title with its date: "Round 7 · Oct 3", or the span when its games were played
 *  over several days ("Round 1 · Oct 3–4", "Round 1 · Sep 26 – Oct 24"). */
fun roundTitle(round: String, games: List<Fixture>, zone: ZoneId = ZoneId.systemDefault()): String {
    val days = games.mapNotNull { it.day(zone) }.toSortedSet()
    val first = days.firstOrNull() ?: return round
    val last = days.last()
    return when {
        first == last -> "$round · ${dayLabel(first)}"
        first.year == last.year && first.month == last.month -> "$round · ${dayLabel(first)}–${last.dayOfMonth}"
        else -> "$round · ${dayLabel(first)} – ${dayLabel(last)}"
    }
}

/** Fixtures grouped by round, in the order they come. */
fun rounds(fixtures: List<Fixture>): List<Pair<String, List<Fixture>>> {
    val groups = LinkedHashMap<String, MutableList<Fixture>>()
    for (fixture in fixtures) groups.getOrPut(fixture.round ?: "Other") { mutableListOf() } += fixture
    return groups.map { it.key to it.value }
}

// Filters

/** The site's status filter on a roster (`StatusFilter` in the data package). */
enum class StatusFilter(val title: String) {
    All("All"), Eligible("Eligible"), Warning("Warning"), Ineligible("Ineligible");

    fun includes(status: VerdictStatus): Boolean = when (this) {
        All -> true
        Eligible -> status == VerdictStatus.Eligible
        Warning -> status == VerdictStatus.OnTrack || status == VerdictStatus.Caution
        Ineligible -> status == VerdictStatus.Ineligible || status == VerdictStatus.Doubtful
    }
}

/** The match-type filter on a player's matches. */
enum class GameFilter(val title: String) {
    All("All"), Played("Played"), Started("Started"), Sub("Subs");

    fun includes(game: ClubRugby.PlayerGame): Boolean = when (this) {
        All -> true
        Played -> game.role != ClubRugby.GameRole.Unused
        Started -> game.role == ClubRugby.GameRole.Started
        Sub -> game.role == ClubRugby.GameRole.Sub
    }
}

// Rosters and players

/** The player's matches on every side that has any, named by side in order: "6 D1, 2 D3
 *  matches", so a verdict that rests on another side's matches says where they were. */
fun Verdict.matchesBySide(label: String): String {
    val counts = (listOf(label to participation) + otherSides.map { it.label to it.participation })
        .filter { it.second > 0 }
        .sortedWith(compareBy(NaturalOrder) { it.first })
    if (counts.isEmpty()) return "No matches"
    val total = counts.sumOf { it.second }
    return counts.joinToString(", ") { "${it.second} ${it.first}" } + if (total == 1) " match" else " matches"
}

/** A roster row's second line: matches by side and the main reason for the status. */
fun Verdict.rosterDetail(side: String): String {
    val reason = (reasons + doubts + cautions + pending).firstOrNull() ?: return matchesBySide(side)
    return "${matchesBySide(side)} · $reason"
}

/** The verdict's reasons, doubts, cautions and pending notes, each once: the same sentence
 *  can be both a doubt and pending. */
val Verdict.notes: List<String> get() = (reasons + doubts + cautions + pending).distinct()

/** One team's fixtures in one competition: played newest first, then to come. */
data class CompetitionGroup(val id: String, val name: String, val played: List<Fixture>, val upcoming: List<Fixture>)

/** A team's fixtures by competition, by competition name. */
fun competitionGroups(fixtures: List<Fixture>): List<CompetitionGroup> =
    fixtures.groupBy { it.compId }.map { (compId, games) ->
        CompetitionGroup(
            id = compId,
            name = games.first().compName,
            played = games.filter { it.isPlayed }.sortedByDescending { it.dateTime },
            upcoming = games.filter { !it.isPlayed }.sortedBy { it.dateTime },
        )
    }.sortedWith(compareBy(NaturalOrder) { it.name })

// Competitions

/** Each team's crest: its own from the ladder, else its club's. */
fun CompetitionFile.crests(fallback: Map<String, String>): Map<String, String> {
    val crests = fallback.toMutableMap()
    for (pool in ladder?.ladderPools.orEmpty()) {
        for (team in pool.teams) Crest.url(team.crest)?.let { crests[team.name] = it }
    }
    return crests
}

val Ladder.nonEmptyPools: List<LadderPool> get() = ladderPools.filter { it.teams.isNotEmpty() }

/** A pool's heading, or null for the one table of a competition with no pools. */
fun poolTitle(pool: LadderPool, totalPools: Int): String? {
    if (totalPools <= 1 && pool.poolName == "pool-default") return null
    return if (pool.poolName == "pool-default") "Table" else pool.poolName
}

/** A table figure: whole numbers without a decimal point. */
fun formatNumber(value: Double): String =
    if (value == Math.rint(value)) value.toLong().toString() else value.toString()

/** A column of a standings or leaders table. */
class ColumnSpec<Row>(val label: String, val title: String, val isTotal: Boolean = false, val value: (Row) -> String)

val standingsColumns: List<ColumnSpec<LadderTeam>> = listOf(
    ColumnSpec("W", "Won") { formatNumber(it.matchesWon) },
    ColumnSpec("D", "Drawn") { formatNumber(it.matchesDrawn) },
    ColumnSpec("L", "Lost") { formatNumber(it.matchesLost) },
    ColumnSpec("P", "Competition points", isTotal = true) { formatNumber(it.totalMatchPoints) },
    ColumnSpec("PD", "Points difference") { formatNumber(it.pointsDifference) },
)

val leaderColumns: List<ColumnSpec<ScoringLeader>> = listOf(
    ColumnSpec("Pts", "Points", isTotal = true) { "${it.points}" },
    ColumnSpec("T", "Tries") { "${it.tries}" },
    ColumnSpec("C", "Conversions") { "${it.conversions}" },
    ColumnSpec("P", "Penalty goals") { "${it.penaltyGoals}" },
    ColumnSpec("DG", "Drop goals") { "${it.dropGoals}" },
)

// Matches

/** A timeline row's second line: when, who and for which team, e.g. "12' · Rashad Finley ·
 *  Cincinnati Wolfhounds". */
fun eventDetail(event: MatchEvent, fixture: Fixture?): String {
    val who = if (event.on != null && event.off != null) "${event.on} on for ${event.off}" else event.player
    val team = when (event.side) {
        "home" -> fixture?.let { shortName(it.homeTeam.name) }
        "away" -> fixture?.let { shortName(it.awayTeam.name) }
        else -> null
    }
    return listOfNotNull(event.minute?.let { "$it'" }, who, team).joinToString(" · ")
}

/** The shirt number to show for a team sheet row, when it is one. */
fun shirtNumber(text: String): Int? = text.toIntOrNull()?.takeIf { it in 0..50 }
