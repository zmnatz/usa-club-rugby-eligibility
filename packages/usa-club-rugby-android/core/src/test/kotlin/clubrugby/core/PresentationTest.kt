package clubrugby.core

import java.io.File
import java.time.ZoneOffset
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Test

/** The layout decisions both native apps share, checked against
 *  `packages/native-fixtures/presentation.json`, which the iOS app's tests read too. */
class PresentationTest {
    private val golden: JsonObject = Json.parseToJsonElement(
        File(System.getProperty("clubrugby.nativeFixtures"), "presentation.json").readText(),
    ).jsonObject

    private val json = Json { ignoreUnknownKeys = true }

    private fun JsonElement.strings() = jsonArray.map { it.jsonPrimitive.content }
    private fun JsonElement.pairs() = jsonArray.map { it.jsonArray[0] to it.jsonArray[1] }

    private fun fixture(date: String, home: String = "A", away: String = "B") = json.decodeFromString(
        Fixture.serializer(),
        """{"id":"f","compId":"c","compName":"C","season":"s","dateTime":"$date",
            "homeTeam":{"name":"$home","score":""},"awayTeam":{"name":"$away","score":""}}""",
    )

    @Test
    fun names() {
        for ((input, expected) in golden["shortName"]!!.pairs()) assertEquals(expected.jsonPrimitive.content, shortName(input.jsonPrimitive.content))
        for ((input, expected) in golden["lastNameOrder"]!!.pairs()) assertEquals(expected.jsonPrimitive.content, lastNameOrder(input.jsonPrimitive.content))
        for ((input, expected) in golden["competitionSortKey"]!!.pairs()) assertEquals(expected.jsonPrimitive.content, competitionSortKey(input.jsonPrimitive.content))
        for ((input, expected) in golden["indexLetter"]!!.pairs()) assertEquals(expected.jsonPrimitive.content, indexLetter(input.jsonPrimitive.content))
    }

    @Test
    fun naturalOrderSortsNumbersByValue() {
        for (entry in golden["numericOrder"]!!.jsonArray) {
            val sorted = entry.jsonObject["sorted"]!!.strings()
            assertEquals(sorted, sorted.reversed().sortedWith(NaturalOrder))
        }
    }

    @Test
    fun roundTitles() {
        for (entry in golden["roundTitle"]!!.jsonArray.map { it.jsonObject }) {
            val games = entry["dates"]!!.strings().map { fixture(it) }
            assertEquals(
                entry["title"]!!.jsonPrimitive.content,
                roundTitle(entry["round"]!!.jsonPrimitive.content, games, ZoneOffset.UTC),
            )
        }
    }

    @Test
    fun matchesBySideNamesEachSide() {
        for (entry in golden["matchesBySide"]!!.jsonArray.map { it.jsonObject }) {
            val verdict = json.decodeFromString(
                Verdict.serializer(),
                buildJsonObject {
                    put("playerId", "p"); put("name", "P"); put("teamName", "T"); put("status", "eligible")
                    put("eligible", true); put("played", 0); put("substitute", 0)
                    put("participation", entry["participation"]!!.jsonPrimitive.int)
                    put("otherSides", entry["otherSides"]!!)
                }.toString(),
            )
            assertEquals(entry["text"]!!.jsonPrimitive.content, verdict.matchesBySide(entry["label"]!!.jsonPrimitive.content))
        }
    }

    @Test
    fun filters() {
        val statuses = golden["statusFilter"]!!.jsonObject
        for (filter in StatusFilter.entries) {
            val included = VerdictStatus.entries.filter { filter.includes(it) && it != VerdictStatus.Unknown }.map { it.value }
            assertEquals(statuses[filter.name.lowercase()]!!.strings().toSet(), included.toSet())
        }
        val games = golden["gameFilter"]!!.jsonObject
        val club = Club("a", "A", emptyList())
        for (filter in GameFilter.entries) {
            val included = listOf("Start", "Sub", "R").filter { code ->
                filter.includes(ClubRugby.PlayerGame(fixture("2026-10-03T17:00:00Z"), club, "A", null, ClubRugby.GameRole.of(code)!!))
            }
            assertEquals(games[filter.name.lowercase()]!!.strings(), included)
        }
    }

    @Test
    fun tables() {
        for (entry in golden["poolTitle"]!!.jsonArray.map { it.jsonObject }) {
            val pool = LadderPool("p", entry["poolName"]!!.jsonPrimitive.content, emptyList())
            assertEquals(entry["title"]!!.jsonPrimitive.contentOrNull, poolTitle(pool, entry["totalPools"]!!.jsonPrimitive.int))
        }
        for ((value, expected) in golden["formatNumber"]!!.pairs()) {
            assertEquals(expected.jsonPrimitive.content, formatNumber(value.jsonPrimitive.double))
        }
        assertEquals(listOf("W", "D", "L", "P", "PD"), standingsColumns.map { it.label })
        assertEquals(listOf("Pts", "T", "C", "P", "DG"), leaderColumns.map { it.label })
    }

    @Test
    fun notesAppearOnce() {
        val notes = golden["notes"]!!.jsonObject
        val verdict = json.decodeFromString(
            Verdict.serializer(),
            buildJsonObject {
                put("playerId", "p"); put("name", "P"); put("teamName", "T"); put("status", "doubtful")
                put("eligible", false); put("played", 0); put("substitute", 0); put("participation", 0)
                for (key in listOf("reasons", "doubts", "pending", "cautions")) put(key, notes[key]!!)
            }.toString(),
        )
        assertEquals(notes["expected"]!!.strings(), verdict.notes)
    }

    @Test
    fun searchesAndSortsLists() {
        val clubSearch = golden["clubSearch"]!!.jsonObject
        val clubs = clubSearch["names"]!!.strings().map { Club(it.lowercase(), it, emptyList()) }
        for (entry in clubSearch["cases"]!!.jsonArray.map { it.jsonObject }) {
            assertEquals(entry["expected"]!!.strings(), searchedClubs(clubs, entry["query"]!!.jsonPrimitive.content).map { it.name })
        }
        val list = golden["competitionList"]!!.jsonObject
        val comps = list["names"]!!.strings().map { CompetitionSummary(it, it, 0, 0, 0, false) }
        for (entry in list["cases"]!!.jsonArray.map { it.jsonObject }) {
            assertEquals(entry["expected"]!!.strings(), searchedCompetitions(comps, entry["query"]!!.jsonPrimitive.content).map { it.name })
        }
        assertEquals(golden["playerSearchMinimum"]!!.jsonPrimitive.int, PLAYER_SEARCH_MINIMUM)
    }

    @Test
    fun timelineDetailsAndShirts() {
        for (entry in golden["eventDetail"]!!.jsonArray.map { it.jsonObject }) {
            val event = buildJsonObject {
                for ((key, value) in entry["event"]!!.jsonObject) put(key, value)
            }
            val fixture = fixture("2026-10-03T17:00:00Z", entry["home"]!!.jsonPrimitive.content, entry["away"]!!.jsonPrimitive.content)
            assertEquals(
                entry["text"]!!.jsonPrimitive.content,
                eventDetail(json.decodeFromString(MatchEvent.serializer(), event.toString()), fixture),
            )
        }
        for ((input, expected) in golden["shirtNumber"]!!.pairs()) {
            assertEquals(expected.jsonPrimitive.intOrNull, shirtNumber(input.jsonPrimitive.content))
        }
    }
}
