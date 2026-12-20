package clubrugby.core

import java.time.Instant
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

// The published files the app reads, as @zmnatz/usa-club-rugby-data writes them (its
// data.ts lists them). Unknown fields are ignored, so a field the data package adds
// doesn't break an installed app.

internal val PublishedJson = Json { ignoreUnknownKeys = true }

// index.json

/** `index.json`: the current season's clubs, and when the data was calculated. */
@Serializable
data class PublishedIndex(val generatedAt: String, val season: String, val clubs: List<Club>)

/** A club and its sides, highest division first. */
@Serializable
data class Club(
    /** The club's page path and file name, e.g. "rocky-gorge". */
    val key: String,
    val name: String,
    val sides: List<Side>,
    /** The club's crest, when its ladders have one that isn't the CMS's placeholder. */
    val crest: String? = null,
)

/** One of a club's teams, e.g. "Rocky Gorge MD1" labeled "D1". */
@Serializable
data class Side(val teamName: String, val label: String)

// players.json

/** `players.json`: which clubs each player is in the record of, by CMS id. */
@Serializable
data class PlayersFile(val season: String, val players: Map<String, PlayerIndexEntry>)

@Serializable
data class PlayerIndexEntry(val name: String, val clubs: List<String>)

// verdicts/<key>.json

/** Where a player stands on a side, most urgent first. */
enum class VerdictStatus(val value: String, val title: String) {
    Ineligible("ineligible", "Ineligible"),
    Doubtful("doubtful", "Doubtful"),
    Caution("caution", "Caution"),
    OnTrack("on-track", "On Track"),
    Eligible("eligible", "Eligible"),

    /** A status this version of the app doesn't know. */
    Unknown("unknown", "Unknown");

    companion object {
        fun of(value: String): VerdictStatus = entries.firstOrNull { it.value == value } ?: Unknown
    }
}

/** `verdicts/<key>.json`: one club's verdicts side by side, as of `generatedAt`. */
@Serializable
data class VerdictsFile(
    val season: String,
    val generatedAt: String,
    val club: String,
    val sides: List<VerdictSide>,
)

@Serializable
data class VerdictSide(
    val label: String,
    val teamName: String,
    val summary: DivisionSummary,
    val players: List<Verdict>,
)

@Serializable
data class DivisionSummary(
    val total: Int,
    val eligible: Int,
    val onTrack: Int,
    val caution: Int,
    val competitions: List<String> = emptyList(),
)

/** One player's verdict on one side. */
@Serializable
data class Verdict(
    val playerId: String,
    val name: String,
    val teamName: String,
    /** As published; see [verdictStatus]. */
    val status: String,
    val eligible: Boolean,
    val played: Int,
    val substitute: Int,
    /** Match Participation on this side: played plus substitute. */
    val participation: Int,
    val otherSides: List<OtherSide> = emptyList(),
    val reasons: List<String> = emptyList(),
    val doubts: List<String> = emptyList(),
    val pending: List<String> = emptyList(),
    val cautions: List<String> = emptyList(),
) {
    val verdictStatus: VerdictStatus get() = VerdictStatus.of(status)

    @Serializable
    data class OtherSide(val label: String, val participation: Int)
}

// seasons.json

@Serializable
data class SeasonsFile(val seasons: List<LockedSeason>)

/** A Locked Season: one whose verdicts are final. */
@Serializable
data class LockedSeason(val season: String, val slug: String, val clubs: Int, val unplacedTeams: Int)

// competitions.json, competitions/<id>.json

@Serializable
data class CompetitionsFile(val seasons: List<CompetitionSeason>)

@Serializable
data class CompetitionSeason(
    val season: String,
    val slug: String,
    val current: Boolean,
    val competitions: List<CompetitionSummary>,
)

@Serializable
data class CompetitionSummary(
    val id: String,
    val name: String,
    val teams: Int,
    val results: Int,
    val fixtures: Int,
    val hasLadder: Boolean,
)

/** `competitions/<id>.json`: a competition's ladder, fixtures and scoring leaders. */
@Serializable
data class CompetitionFile(
    val id: String,
    val name: String,
    val season: String,
    val current: Boolean? = null,
    val ladder: Ladder? = null,
    val fixtures: List<Fixture>,
    /** Team name to club key, for a current competition's teams. */
    val clubs: Map<String, String>? = null,
    val leaders: Leaders? = null,
)

@Serializable
data class Fixture(
    val id: String,
    val compId: String,
    val compName: String,
    val season: String,
    val dateTime: String,
    val round: String? = null,
    val status: String? = null,
    val homeTeam: TeamScore,
    val awayTeam: TeamScore,
) {
    /** Both scores are in. */
    val isPlayed: Boolean get() = homeTeam.score.isNotEmpty() && awayTeam.score.isNotEmpty()

    val instant: Instant? get() = PublishedDate.parse(dateTime)
}

@Serializable
data class TeamScore(val name: String, val score: String)

@Serializable
data class Ladder(val hasPools: Boolean, val ladderPools: List<LadderPool>)

@Serializable
data class LadderPool(val id: String, val poolName: String, val teams: List<LadderTeam>)

@Serializable
data class LadderTeam(
    val id: String,
    val name: String,
    /** The team's crest, which may be the CMS's placeholder: see [Crest.url]. */
    val crest: String? = null,
    val position: Double,
    val matchesPlayed: Double,
    val matchesWon: Double,
    val matchesLost: Double,
    val matchesDrawn: Double,
    val pointsFor: Double,
    val pointsAgainst: Double,
    val pointsDifference: Double,
    val totalMatchPoints: Double,
)

@Serializable
data class Leaders(val games: Int, val players: List<ScoringLeader>)

@Serializable
data class ScoringLeader(
    val playerId: String,
    val name: String,
    val team: String,
    val tries: Int,
    val conversions: Int,
    val penaltyGoals: Int,
    val dropGoals: Int,
    val points: Int,
    val games: Int,
)

// competitions/<id>.matches.json

@Serializable
data class MatchesFile(val id: String, val matches: Map<String, MatchDetail>)

/** A played match's team sheets and events. */
@Serializable
data class MatchDetail(
    val id: String,
    val dateTime: String,
    val venue: String,
    val sheets: Sheets,
    val events: List<MatchEvent>,
) {
    @Serializable
    data class Sheets(val home: MatchSheet, val away: MatchSheet)
}

@Serializable
data class MatchSheet(val starters: List<SheetPlayer>, val substitutes: List<SheetPlayer>)

@Serializable
data class SheetPlayer(
    /** The CMS player id; empty for a coach. */
    val id: String,
    val name: String,
    val position: String,
    val shirtNumber: String,
    val withheld: Boolean,
    val cameOn: Boolean? = null,
)

@Serializable
data class MatchEvent(
    val minute: String? = null,
    /** "score", "miss", "substitution", "card" or "other". */
    val kind: String,
    /** The CMS's type, e.g. "Try". */
    val type: String,
    val player: String? = null,
    val on: String? = null,
    val off: String? = null,
    /** "home", "away", or null when the record doesn't say. */
    val side: String? = null,
)

// clubs/<key>.json, fixtures.json

/** `clubs/<key>.json`: a club's Match Participation, one row for each player, team and
 *  competition, with the fixtures they were named for. */
@Serializable
data class ClubRecordFile(val season: String, val generatedAt: String, val rows: List<ParticipationRow>)

@Serializable
data class ParticipationRow(
    val playerId: String,
    val teamName: String,
    val competition: String,
    /** Fixture id to how they took part: "Start", "Sub" (came on) or "R" (named, didn't come on). */
    val rounds: Map<String, String>,
)

/** `fixtures.json`: every fixture of the current season, played or not. */
@Serializable
data class FixturesFile(val season: String, val fixtures: List<Fixture>)

// Crests and dates

object Crest {
    /** A crest's address, or null for none or the CMS's generic placeholder (which most
     *  teams carry instead of a logo). */
    fun url(crest: String?): String? = crest?.takeUnless { it.isEmpty() || it.contains("/NonVideo/") }
}

object PublishedDate {
    /** A published time, e.g. "2026-12-19T11:18:01.821Z" or "2027-02-01T17:00:00Z". */
    fun parse(text: String): Instant? = runCatching { Instant.parse(text) }.getOrNull()
}
