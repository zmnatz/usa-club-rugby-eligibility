package clubrugby.core

import java.io.File
import java.nio.file.Files
import java.time.ZoneOffset
import java.util.Collections
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Assume.assumeTrue
import org.junit.Test

// src/test/resources/data is a trimmed copy of a real public/data: two clubs, a dozen
// players a side, one current competition with two match records.

private val fixtures = File(StoreTest::class.java.getResource("/data/index.json")!!.toURI()).parentFile
private const val GENERATED_AT = "2026-12-19T11:18:01.821Z"
private const val COMPETITION = "KPZzvnWvjY3nREkc7"
private const val ALAN_AGUILAR = "pXAr2fwCRZKw3Y4v2"

private fun temporaryDirectory(): File = Files.createTempDirectory("ClubRugbyTest").toFile()

/** A source that records what the store asks the site for. */
private class CountingSource(root: File) : PublishedSource {
    private val inner = DirectorySource(root)
    val paths: MutableList<String> = Collections.synchronizedList(mutableListOf())

    override suspend fun read(path: String): ByteArray {
        paths += path
        return inner.read(path)
    }
}

private fun service(source: PublishedSource = DirectorySource(fixtures)) =
    ClubRugby(PublishedStore(source, temporaryDirectory()))

private suspend inline fun <reified E : Throwable> assertThrows(block: () -> Unit) {
    try {
        block()
    } catch (error: Throwable) {
        if (error is E) return
        throw error
    }
    fail("Expected ${E::class.simpleName}")
}

class StoreTest {
    @Test
    fun syncDownloadsTheCoreFilesThenOnlyTheIndex() = runTest {
        val source = CountingSource(fixtures)
        val store = PublishedStore(source, temporaryDirectory())

        assertNull(store.cachedGeneratedAt())
        assertEquals(PublishedStore.SyncOutcome.Updated(GENERATED_AT), store.sync())
        assertEquals(
            setOf(
                "index.json", "players.json", "competitions.json", "seasons.json", "fixtures.json",
                "verdicts/akron-women.json", "verdicts/chicago-griffins.json",
            ),
            source.paths.toSet(),
        )
        assertEquals(GENERATED_AT, store.cachedGeneratedAt())

        assertEquals(PublishedStore.SyncOutcome.UpToDate(GENERATED_AT), store.sync())
        assertEquals(8, source.paths.size)
    }

    @Test
    fun answersFromTheDeviceAfterSync() = runTest {
        val source = CountingSource(fixtures)
        val service = ClubRugby(PublishedStore(source, temporaryDirectory()))
        service.store.sync()
        val synced = source.paths.size

        service.player(ALAN_AGUILAR)
        service.clubEligibility("akron-women")
        assertEquals(synced, source.paths.size)
    }

    @Test
    fun fetchesACompetitionOnceWhenFirstAsked() = runTest {
        val source = CountingSource(fixtures)
        val cache = temporaryDirectory()
        PublishedStore(source, cache).sync()

        ClubRugby(PublishedStore(source, cache)).competition(COMPETITION)
        ClubRugby(PublishedStore(source, cache)).competition(COMPETITION)
        assertEquals(1, source.paths.count { it == "competitions/$COMPETITION.json" })
    }

    @Test
    fun aFailedSyncKeepsTheDataItHad() = runTest {
        val cache = temporaryDirectory()
        PublishedStore(DirectorySource(fixtures), cache).sync()

        val noVerdicts = PublishedSource { path ->
            if (path.startsWith("verdicts/")) throw PublishedException.Missing(path)
            DirectorySource(fixtures).read(path)
        }
        val broken = PublishedStore(noVerdicts, cache)
        assertThrows<PublishedException.Missing> { broken.sync(force = true) }
        assertEquals(GENERATED_AT, broken.cachedGeneratedAt())
        assertEquals(listOf("current"), cache.list()!!.toList())
    }
}

class QueryTest {
    @Test
    fun listsClubs() = runTest {
        val list = service().listClubs()
        assertEquals("2026/2027", list.season)
        assertEquals(listOf("akron-women", "chicago-griffins"), list.clubs.map { it.key })
        assertEquals(listOf("chicago-griffins"), service().listClubs("griff").clubs.map { it.key })
    }

    @Test
    fun filtersAClubsVerdictsBySideAndStatus() = runTest {
        val all = service().clubEligibility("chicago-griffins")
        assertEquals(listOf("D1", "D2", "D3"), all.sides.map { it.label })

        val d1 = service().clubEligibility("chicago-griffins", side = "d1", status = VerdictStatus.Eligible)
        assertEquals(listOf("D1"), d1.sides.map { it.label })
        assertTrue(d1.sides[0].players.isNotEmpty())
        assertTrue(d1.sides[0].players.all { it.verdictStatus == VerdictStatus.Eligible })
        assertEquals(all.sides[0].summary, d1.sides[0].summary)
    }

    @Test
    fun sortsPlayersMostUrgentFirst() = runTest {
        for (side in service().clubEligibility("chicago-griffins").sides) {
            val ranks = side.players.map { it.verdictStatus.ordinal }
            assertEquals(ranks.sorted(), ranks)
        }
    }

    @Test
    fun unknownClubThrows() = runTest {
        assertThrows<PublishedException.UnknownClub> { service().clubEligibility("nowhere") }
    }

    @Test
    fun findsPlayersByPartialNameInAnyOrder() = runTest {
        assertEquals(ALAN_AGUILAR, service().searchPlayers("aguil al").firstOrNull()?.id)
        assertTrue(service().searchPlayers("zzzz").isEmpty())
    }

    @Test
    fun givesAPlayersVerdictOnEachSide() = runTest {
        val profile = service().player(ALAN_AGUILAR)
        assertEquals("Alan Aguilar", profile.name)
        assertEquals(GENERATED_AT, profile.generatedAt)
        assertEquals(listOf("chicago-griffins"), profile.clubs.map { it.club.key })
        val d1 = profile.clubs[0].sides.first { it.label == "D1" }
        assertEquals(VerdictStatus.Eligible, d1.verdict.verdictStatus)
        assertEquals(6, d1.verdict.participation)
    }

    @Test
    fun listsSeasonsAndCompetitions() = runTest {
        assertTrue(service().listSeasons().locked.any { it.slug == "2025-26" })
        assertEquals(listOf(COMPETITION), service().currentCompetitions().map { it.id })
        assertEquals(COMPETITION, service().searchCompetitions("midwest d1").firstOrNull()?.id)
    }

    @Test
    fun filtersACompetitionsFixtures() = runTest {
        val all = service().competition(COMPETITION)
        assertNotNull(all.ladder)
        assertTrue(service().competition(COMPETITION, played = true).fixtures.all { it.isPlayed })
        val team = all.fixtures.first().homeTeam.name.take(6).lowercase()
        val teams = service().competition(COMPETITION, team = team).fixtures
        assertTrue(teams.isNotEmpty() && teams.size <= all.fixtures.size)
    }

    @Test
    fun listsAClubsFixtures() = runTest {
        val fixtures = service().clubFixtures("chicago-griffins")
        assertEquals(9, fixtures.size)
        val names = service().club("chicago-griffins").sides.map { it.teamName }.toSet()
        assertTrue(fixtures.all { it.homeTeam.name in names || it.awayTeam.name in names })
    }

    @Test
    fun listsAPlayersGamesNewestFirst() = runTest {
        val games = service().playerGames(ALAN_AGUILAR)
        assertTrue(games.isNotEmpty())
        val times = games.map { it.fixture.instant!! }
        assertEquals(times.sortedDescending(), times)
        assertTrue(games.any { it.role == ClubRugby.GameRole.Started })
        assertTrue(games.all { it.club.key == "chicago-griffins" })
    }

    @Test
    fun countsAPlayersScoringPoints() = runTest {
        val service = service()
        // One try in the fixture competition's scoring leaders; his other competitions have no
        // file in the fixtures, so they contribute nothing.
        assertEquals(5, service.playerPoints(ALAN_AGUILAR, service.playerGames(ALAN_AGUILAR)))
    }

    @Test
    fun givesAMatchRecord() = runTest {
        assertFalse(service().match(COMPETITION, "036b0875a536d1922").sheets.home.starters.isEmpty())
        assertThrows<PublishedException.UnknownMatch> { service().match(COMPETITION, "nope") }
    }
}

class TextTest {
    @Test
    fun scoresNames() {
        assertEquals(0, SearchText.score("Alan Aguilar", "alan aguilar"))
        assertEquals(1, SearchText.score("Alan Aguilar", "ala"))
        assertEquals(2, SearchText.score("Alan Aguilar", "agu al"))
        assertEquals(3, SearchText.score("Alan Aguilar", "guil"))
        assertEquals(0, SearchText.score("José Núñez", "jose nunez"))
        assertNull(SearchText.score("Alan Aguilar", "bob"))
    }

    @Test
    fun saysHowOldAnAnswerIs() = runTest {
        val text = Summaries.player(service().player(ALAN_AGUILAR), ZoneOffset.UTC)
        assertTrue(text, text.startsWith("Alan Aguilar, as of Dec 19."))
        assertTrue(text, text.contains("Chicago Griffins. D1: Eligible (6 matches)"))
    }

    @Test
    fun summarizesAClub() = runTest {
        val file = service().clubEligibility("chicago-griffins", side = "D1")
        assertTrue(Summaries.club("Chicago Griffins", file, zone = ZoneOffset.UTC).contains("D1: 64 of 88 eligible"))
    }
}

/** Decodes every file of a real build, when there is one at the repo's public/data
 *  (`bun run data`), so a shape the app can't read shows up here. */
class PublishedDataTest {
    @Test
    fun decodesEveryCurrentFile() = runTest {
        val root = File(System.getProperty("clubrugby.publishedData") ?: "")
        assumeTrue(File(root, "verdicts").isDirectory)
        val service = ClubRugby(PublishedStore(DirectorySource(root), temporaryDirectory()))
        service.store.sync()
        for (club in service.listClubs().clubs) {
            val file = service.clubEligibility(club.key)
            assertEquals(club.sides.map { it.label }, file.sides.map { it.label })
            assertTrue(file.sides.flatMap { it.players }.none { it.verdictStatus == VerdictStatus.Unknown })
        }
        for (competition in service.currentCompetitions()) {
            val file = service.competition(competition.id)
            val played = file.fixtures.firstOrNull { it.isPlayed } ?: continue
            runCatching { service.match(competition.id, played.id) }
        }
    }
}
