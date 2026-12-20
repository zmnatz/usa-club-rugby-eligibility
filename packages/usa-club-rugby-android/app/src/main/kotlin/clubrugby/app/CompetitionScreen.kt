package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import clubrugby.core.ColumnSpec
import clubrugby.core.CompetitionFile
import clubrugby.core.Fixture
import clubrugby.core.LadderTeam
import clubrugby.core.Leaders
import clubrugby.core.ScoringLeader
import clubrugby.core.crests
import clubrugby.core.day
import clubrugby.core.formatNumber
import clubrugby.core.leaderColumns
import clubrugby.core.nonEmptyPools
import clubrugby.core.poolTitle
import clubrugby.core.roundTitle
import clubrugby.core.rounds
import clubrugby.core.shortName
import clubrugby.core.standingsColumns
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

private enum class Part(val title: String) {
    Standings("Standings"), Results("Results"), Fixtures("Fixtures"), Leaders("Leaders")
}

/** One competition: its standings, results, fixtures or scoring leaders, one at a time. */
@Composable
fun CompetitionScreen(state: AppState, nav: NavHostController, id: String) {
    var part by rememberSaveable { mutableStateOf<Part?>(null) }
    Load(state, id, { state.service.competition(id) to state.service.teamCrests() }) { (file, clubCrests) ->
        val crests = file.crests(clubCrests)
        val results = file.fixtures.filter { it.isPlayed }.sortedByDescending { it.dateTime }
        val upcoming = file.fixtures.filter { !it.isPlayed }.sortedBy { it.dateTime }
        val parts = Part.entries.filter {
            when (it) {
                Part.Standings -> file.ladder?.nonEmptyPools?.isNotEmpty() == true
                Part.Results -> results.isNotEmpty()
                Part.Fixtures -> upcoming.isNotEmpty()
                Part.Leaders -> file.leaders?.players?.isNotEmpty() == true
            }
        }
        val shown = part?.takeIf { it in parts } ?: parts.firstOrNull()
        AppScreen(
            state, nav,
            title = { TitleText(file.name) },
            actions = { ShareAction("competition/$id/") },
        ) {
            LazyColumn {
                if (parts.size > 1) item { Segments(parts, shown, { it.title }, { part = it }) }
                item { Footnote(file.season) }
                when (shown) {
                    Part.Standings -> standings(file, crests, nav)
                    Part.Results -> results(id, results, crests, nav)
                    Part.Fixtures -> upcoming(upcoming, crests)
                    Part.Leaders -> file.leaders?.let { leaders(it, file.current == true, crests, nav) }
                    null -> item {
                        Text(
                            "No standings, results or fixtures.",
                            modifier = Modifier.fillMaxWidth().padding(24.dp),
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            }
        }
    }
}

private fun LazyListScope.standings(file: CompetitionFile, crests: Map<String, String>, nav: NavHostController) {
    val pools = file.ladder?.nonEmptyPools.orEmpty()
    val clubs = if (file.current == true) file.clubs.orEmpty() else emptyMap()
    pools.forEachIndexed { index, pool ->
        poolTitle(pool, pools.size)?.let { title -> item { SectionHeader(title) } }
        item {
            PinnedTable(
                title = "Team",
                rows = pool.teams.sortedBy { it.position },
                columns = standingsColumns,
                leadingWidth = 178.dp,
                rowHeight = 46.dp,
            ) { team -> TeamCell(team, crests, clubs[team.name], nav) }
        }
        if (index == pools.lastIndex) {
            item { Footnote("W won, D drawn, L lost, P competition points, PD points difference.") }
        }
    }
}

@Composable
private fun TeamCell(team: LadderTeam, crests: Map<String, String>, clubKey: String?, nav: NavHostController) {
    val open = if (clubKey != null) Modifier.clickable { nav.navigate(Routes.club(clubKey)) } else Modifier
    Row(open.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            formatNumber(team.position),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(end = 2.dp),
        )
        CrestImage(crests[team.name], 20.dp)
        Text(shortName(team.name), fontSize = 13.sp, maxLines = 2, lineHeight = 16.sp)
    }
}

/** Played fixtures, newest round first, each one leading to its match. */
private fun LazyListScope.results(
    competition: String,
    fixtures: List<Fixture>,
    crests: Map<String, String>,
    nav: NavHostController,
) {
    for ((round, games) in rounds(fixtures)) {
        item { SectionHeader(roundTitle(round, games)) }
        items(games.size) { index ->
            val fixture = games[index]
            Column(
                Modifier.fillMaxWidth()
                    .clickable { nav.navigate(Routes.match(competition, fixture.id)) }
                    .padding(horizontal = 16.dp, vertical = 8.dp),
            ) {
                ScoreLine(fixture.homeTeam, fixture.awayTeam, crests)
                ScoreLine(fixture.awayTeam, fixture.homeTeam, crests)
            }
        }
    }
}

/** Fixtures to come, soonest first, by day. */
private fun LazyListScope.upcoming(fixtures: List<Fixture>, crests: Map<String, String>) {
    val days = fixtures.groupBy { it.day() }
    val heading = DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)
    for (day in days.keys.filterNotNull().sorted()) {
        item { SectionHeader(day.format(heading)) }
        val games = days[day].orEmpty()
        items(games.size) { index ->
            val fixture = games[index]
            ListItem(
                leadingContent = { CrestImage(crests[fixture.homeTeam.name]) },
                headlineContent = { Text("${shortName(fixture.homeTeam.name)} v ${shortName(fixture.awayTeam.name)}") },
            )
        }
    }
    days[null]?.let { games ->
        item { SectionHeader("Date to be set") }
        items(games.size) { index ->
            val fixture = games[index]
            ListItem(
                leadingContent = { CrestImage(crests[fixture.homeTeam.name]) },
                headlineContent = { Text("${shortName(fixture.homeTeam.name)} v ${shortName(fixture.awayTeam.name)}") },
            )
        }
    }
}

private class LeaderRow(val rank: Int, val leader: ScoringLeader)

private fun LazyListScope.leaders(
    leaders: Leaders,
    linkPlayers: Boolean,
    crests: Map<String, String>,
    nav: NavHostController,
) {
    val rows = leaders.players.take(25).mapIndexed { index, leader -> LeaderRow(index + 1, leader) }
    val columns = leaderColumns.map { column ->
        ColumnSpec<LeaderRow>(column.label, column.title, column.isTotal) { column.value(it.leader) }
    }
    item {
        PinnedTable("Player", rows, columns, leadingWidth = 176.dp, rowHeight = 38.dp) { row ->
            val open = if (linkPlayers && row.leader.playerId.isNotEmpty()) {
                Modifier.clickable { nav.navigate(Routes.player(row.leader.playerId)) }
            } else {
                Modifier
            }
            Row(open.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "${row.rank}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                CrestImage(crests[row.leader.team], 20.dp)
                Text(row.leader.name, fontSize = 13.sp, maxLines = 1)
            }
        }
    }
    item {
        Footnote(
            "From the ${leaders.games} match records with scoring events. Pts points, T tries, " +
                "C conversions, P penalty goals, DG drop goals.",
        )
    }
}
