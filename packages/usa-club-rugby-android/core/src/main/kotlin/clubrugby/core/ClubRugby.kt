package clubrugby.core

import java.time.Instant

/**
 * The questions the app answers, one for each tool of the MCP server
 * (`packages/usa-club-rugby-mcp`): list_clubs, get_club_eligibility, search_players,
 * get_player, list_seasons, get_competition and get_match. Every answer comes from the
 * published files, through a [PublishedStore].
 */
class ClubRugby(val store: PublishedStore) {
    data class ClubList(val season: String, val generatedAt: String, val clubs: List<Club>)

    private suspend fun index() = store.file("index.json", PublishedIndex.serializer())

    // list_clubs

    /** The current season's clubs, optionally only those whose name or key contains [search]. */
    suspend fun listClubs(search: String? = null): ClubList {
        val index = index()
        val text = search?.let(SearchText::normalize).orEmpty()
        val clubs = index.clubs.filter {
            text.isEmpty() || SearchText.normalize(it.name).contains(text) || it.key.contains(text)
        }
        return ClubList(index.season, index.generatedAt, clubs)
    }

    suspend fun club(key: String): Club =
        index().clubs.firstOrNull { it.key == key } ?: throw PublishedException.UnknownClub(key)

    /** Every fixture this season involving one of a club's teams, played and to come. */
    suspend fun clubFixtures(key: String): List<Fixture> {
        val names = club(key).sides.map { it.teamName }.toSet()
        return store.file("fixtures.json", FixturesFile.serializer()).fixtures
            .filter { it.homeTeam.name in names || it.awayTeam.name in names }
    }

    /** Each current-season team's crest, by team name: its club's, from the index. */
    suspend fun teamCrests(): Map<String, String> {
        val crests = mutableMapOf<String, String>()
        for (club in index().clubs) {
            val url = Crest.url(club.crest) ?: continue
            for (side in club.sides) crests[side.teamName] = url
        }
        return crests
    }

    // get_club_eligibility

    /** A club's verdicts side by side, optionally one side (by label, e.g. "D1") or one
     *  status, most urgent first. */
    suspend fun clubEligibility(club: String, side: String? = null, status: VerdictStatus? = null): VerdictsFile {
        val file = store.optionalFile("verdicts/$club.json", VerdictsFile.serializer())
            ?: throw PublishedException.UnknownClub(club)
        val sides = file.sides
            .filter { side == null || it.label.equals(side, ignoreCase = true) }
            .map { item ->
                item.copy(
                    players = item.players
                        .filter { status == null || it.verdictStatus == status }
                        .sortedWith(compareBy({ it.verdictStatus.ordinal }, { it.name })),
                )
            }
        return file.copy(sides = sides)
    }

    // search_players

    data class PlayerMatch(val id: String, val name: String, val clubs: List<String>)

    /** Current-season players whose name matches [name], best matches first. */
    suspend fun searchPlayers(name: String, limit: Int = 50): List<PlayerMatch> {
        val players = store.file("players.json", PlayersFile.serializer()).players
        return SearchText.rank(players.map { PlayerMatch(it.key, it.value.name, it.value.clubs) }, name, limit) { it.name }
    }

    // get_player

    data class PlayerProfile(val id: String, val name: String, val generatedAt: String, val clubs: List<PlayerClub>)

    /** A player's verdict on each side of one club. */
    data class PlayerClub(val club: Club, val sides: List<PlayerSide>)

    data class PlayerSide(val label: String, val verdict: Verdict)

    /** One player's current-season verdicts at each club they're in the record of. */
    suspend fun player(id: String): PlayerProfile {
        val entry = store.file("players.json", PlayersFile.serializer()).players[id]
            ?: throw PublishedException.UnknownPlayer(id)
        val index = index()
        val clubs = entry.clubs.mapNotNull { key ->
            val club = index.clubs.firstOrNull { it.key == key } ?: return@mapNotNull null
            val file = store.optionalFile("verdicts/$key.json", VerdictsFile.serializer()) ?: return@mapNotNull null
            val sides = file.sides.mapNotNull { side ->
                side.players.firstOrNull { it.playerId == id }?.let { PlayerSide(side.label, it) }
            }
            if (sides.isEmpty()) null else PlayerClub(club, sides)
        }
        return PlayerProfile(id, entry.name, index.generatedAt, clubs)
    }

    /** How a player took part in a game. */
    enum class GameRole(val code: String, val title: String) {
        Started("Start", "Started"),
        Sub("Sub", "Sub"),

        /** Named among the replacements, but didn't come on. */
        Unused("R", "Not used");

        companion object {
            fun of(code: String): GameRole? = entries.firstOrNull { it.code == code }
        }
    }

    /** A game a player was named for: the fixture, their team in it and how they took part. */
    data class PlayerGame(
        val fixture: Fixture,
        val club: Club,
        val teamName: String,
        /** The team's side label, e.g. "D1", when the club's index lists it. */
        val side: String?,
        val role: GameRole,
    ) {
        val id: String get() = "${fixture.id}/$teamName"

        /** Whether the player's team is the home team. */
        val isHome: Boolean get() = fixture.homeTeam.name == teamName
        val opponent: String get() = if (isHome) fixture.awayTeam.name else fixture.homeTeam.name

        /** The player's team's score and the opponent's, when the game has a result. */
        val score: Pair<Int, Int>?
            get() {
                val home = fixture.homeTeam.score.toIntOrNull() ?: return null
                val away = fixture.awayTeam.score.toIntOrNull() ?: return null
                return if (isHome) home to away else away to home
            }
    }

    /** Every game this season a player was named for, at every club, newest first: from each
     *  club's Match Participation (`clubs/<key>.json`) and the season's fixtures. */
    suspend fun playerGames(id: String): List<PlayerGame> {
        val entry = store.file("players.json", PlayersFile.serializer()).players[id]
            ?: throw PublishedException.UnknownPlayer(id)
        val index = index()
        val byId = store.file("fixtures.json", FixturesFile.serializer()).fixtures.associateBy { it.id }
        val games = mutableListOf<PlayerGame>()
        for (key in entry.clubs) {
            val club = index.clubs.firstOrNull { it.key == key } ?: continue
            val record = store.optionalFile("clubs/$key.json", ClubRecordFile.serializer()) ?: continue
            for (row in record.rows.filter { it.playerId == id }) {
                val side = club.sides.firstOrNull { it.teamName == row.teamName }?.label
                for ((fixtureId, code) in row.rounds) {
                    val fixture = byId[fixtureId] ?: continue
                    val role = GameRole.of(code) ?: continue
                    games += PlayerGame(fixture, club, row.teamName, side, role)
                }
            }
        }
        return games.sortedByDescending { it.fixture.instant ?: Instant.MIN }
    }

    /** Points a player scored this season, summed over the competitions they were named in,
     *  from each competition's scoring leaders. Competitions whose file can't be read
     *  contribute nothing, as do matches with no scoring record. */
    suspend fun playerPoints(id: String, games: List<PlayerGame>): Int {
        var total = 0
        for (compId in games.map { it.fixture.compId }.toSet()) {
            val file = runCatching { store.optionalFile("competitions/$compId.json", CompetitionFile.serializer()) }
                .getOrNull() ?: continue
            total += file.leaders?.players.orEmpty().filter { it.playerId == id }.sumOf { it.points }
        }
        return total
    }

    // list_seasons

    data class SeasonList(
        /** The Locked Seasons, newest first. */
        val locked: List<LockedSeason>,
        /** Every season's competitions, newest first. */
        val competitions: List<CompetitionSeason>,
    )

    suspend fun listSeasons(): SeasonList = SeasonList(
        store.optionalFile("seasons.json", SeasonsFile.serializer())?.seasons.orEmpty(),
        store.optionalFile("competitions.json", CompetitionsFile.serializer())?.seasons.orEmpty(),
    )

    /** The current season's competitions. */
    suspend fun currentCompetitions(): List<CompetitionSummary> =
        listSeasons().competitions.firstOrNull { it.current }?.competitions.orEmpty()

    /** Competitions in any season whose name matches [name], best matches first. */
    suspend fun searchCompetitions(name: String, limit: Int = 50): List<CompetitionSummary> {
        val all = listSeasons().competitions.flatMap { it.competitions }
        if (name.isBlank()) return all.take(limit)
        return SearchText.rank(all, name, limit) { it.name }
    }

    private suspend fun isListed(id: String) =
        listSeasons().competitions.any { season -> season.competitions.any { it.id == id } }

    // get_competition

    /** A competition's ladder, fixtures and leaders. [team] keeps fixtures with a team whose
     *  name contains it; [played] keeps results (true) or upcoming fixtures (false). */
    suspend fun competition(id: String, team: String? = null, played: Boolean? = null): CompetitionFile {
        val file = (if (isListed(id)) store.optionalFile("competitions/$id.json", CompetitionFile.serializer()) else null)
            ?: throw PublishedException.UnknownCompetition(id)
        val text = team?.let(SearchText::normalize).orEmpty()
        return file.copy(
            fixtures = file.fixtures.filter { fixture ->
                (text.isEmpty() || listOf(fixture.homeTeam.name, fixture.awayTeam.name)
                    .any { SearchText.normalize(it).contains(text) }) &&
                    (played == null || fixture.isPlayed == played)
            },
        )
    }

    // get_match

    /** A played match's team sheets and events, when the record has them. */
    suspend fun match(competition: String, fixture: String): MatchDetail {
        val file = if (isListed(competition)) {
            store.optionalFile("competitions/$competition.matches.json", MatchesFile.serializer())
        } else {
            null
        }
        return file?.matches?.get(fixture) ?: throw PublishedException.UnknownMatch(fixture)
    }
}
