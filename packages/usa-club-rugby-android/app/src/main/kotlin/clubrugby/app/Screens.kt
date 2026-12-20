package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.Fixture
import clubrugby.core.MatchSheet
import clubrugby.core.SearchText
import clubrugby.core.Summaries
import clubrugby.core.Verdict
import clubrugby.core.VerdictStatus
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@Composable
private fun SectionHeader(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.primary,
        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 4.dp),
    )
}

@Composable
private fun SearchField(value: String, onChange: (String) -> Unit, label: String) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

// Clubs

@Composable
fun ClubsScreen(state: AppState, nav: NavHostController) {
    var search by rememberSaveable { mutableStateOf("") }
    Screen("Clubs", state) {
        Load(state, "clubs", { state.service.listClubs() }) { list ->
            val clubs = list.clubs.filter { search.isBlank() || SearchText.score(it.name, search) != null }
            LazyColumn {
                item { SearchField(search, { search = it }, "Club name") }
                items(clubs, key = { it.key }) { club ->
                    ListItem(
                        headlineContent = { Text(club.name) },
                        supportingContent = { Text(club.sides.joinToString(" · ") { it.label }) },
                        modifier = Modifier.clickable { nav.navigate(Routes.club(club.key)) },
                    )
                }
                item { AsOfFooter(state) }
            }
        }
    }
}

@Composable
fun ClubScreen(state: AppState, nav: NavHostController, key: String) {
    var sideLabel by rememberSaveable { mutableStateOf<String?>(null) }
    var status by rememberSaveable { mutableStateOf<String?>(null) }
    Load(state, key, { state.service.club(key) to state.service.clubEligibility(key) }) { (club, file) ->
        Screen(club.name, state, nav) {
            val side = file.sides.firstOrNull { it.label == sideLabel } ?: file.sides.firstOrNull()
            val chosen = status?.let(VerdictStatus::of)
            LazyColumn {
                if (file.sides.size > 1) {
                    item {
                        Row(
                            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            for (item in file.sides) {
                                FilterChip(
                                    selected = item.label == side?.label,
                                    onClick = { sideLabel = item.label },
                                    label = { Text(item.label) },
                                )
                            }
                        }
                    }
                }
                if (side != null) {
                    item {
                        val s = side.summary
                        ListItem(
                            headlineContent = { Text("${s.eligible} of ${s.total} eligible") },
                            supportingContent = { Text("${s.onTrack} on track · ${s.caution} in caution") },
                        )
                    }
                    item {
                        Row(
                            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            FilterChip(selected = chosen == null, onClick = { status = null }, label = { Text("All") })
                            for (option in VerdictStatus.entries.filter { it != VerdictStatus.Unknown }) {
                                FilterChip(
                                    selected = chosen == option,
                                    onClick = { status = option.value },
                                    label = { Text(option.title) },
                                )
                            }
                        }
                    }
                    items(side.players.filter { chosen == null || it.verdictStatus == chosen }, key = { it.playerId }) { verdict ->
                        ListItem(
                            headlineContent = { Text(verdict.name) },
                            supportingContent = { Text("${verdict.participation} matches on ${side.label}") },
                            trailingContent = { StatusBadge(verdict.verdictStatus) },
                            modifier = Modifier.clickable { nav.navigate(Routes.player(verdict.playerId)) },
                        )
                    }
                }
                item { AsOfFooter(state) }
            }
        }
    }
}

// Players

@Composable
fun SearchScreen(state: AppState, nav: NavHostController, initial: String) {
    var query by rememberSaveable(initial) { mutableStateOf(initial) }
    Screen("Players", state) {
        LazyColumn {
            item { SearchField(query, { query = it }, "Player or club name") }
            if (query.trim().length < 2) {
                item {
                    Text(
                        "Type at least two letters of a name.",
                        modifier = Modifier.padding(16.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            } else {
                item {
                    Load(state, query, {
                        state.service.searchPlayers(query) to state.service.listClubs().clubs
                            .let { clubs -> SearchText.rank(clubs, query, 5) { it.name } }
                    }) { (players, clubs) ->
                        Column {
                            if (players.isEmpty() && clubs.isEmpty()) {
                                Text("No players or clubs match \"$query\".", Modifier.padding(16.dp))
                            }
                            for (club in clubs) {
                                ListItem(
                                    headlineContent = { Text(club.name) },
                                    supportingContent = { Text("Club") },
                                    modifier = Modifier.clickable { nav.navigate(Routes.club(club.key)) },
                                )
                            }
                            for (player in players) {
                                ListItem(
                                    headlineContent = { Text(player.name) },
                                    modifier = Modifier.clickable { nav.navigate(Routes.player(player.id)) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun PlayerScreen(state: AppState, nav: NavHostController, id: String) {
    Load(state, id, { state.service.player(id) }) { profile ->
        Screen(profile.name, state, nav) {
            LazyColumn(contentPadding = androidx.compose.foundation.layout.PaddingValues(vertical = 8.dp)) {
                if (profile.clubs.isEmpty()) item { Text("No verdicts this season.", Modifier.padding(16.dp)) }
                items(profile.clubs, key = { it.club.key }) { entry ->
                    Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(entry.club.name, style = MaterialTheme.typography.titleMedium)
                            for (side in entry.sides) VerdictDetail(side.label, side.verdict)
                            Text(
                                "All ${entry.club.name} players",
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.clickable { nav.navigate(Routes.club(entry.club.key)) },
                            )
                        }
                    }
                }
                item { AsOfFooter(state) }
            }
        }
    }
}

@Composable
private fun VerdictDetail(side: String, verdict: Verdict) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(side, style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.weight(1f))
            StatusBadge(verdict.verdictStatus)
        }
        Text("Played ${verdict.played}, substitute ${verdict.substitute}: ${verdict.participation} matches")
        if (verdict.otherSides.isNotEmpty()) {
            Text(
                verdict.otherSides.joinToString(" · ") { "${it.label}: ${it.participation}" },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        for (line in verdict.reasons + verdict.cautions + verdict.pending) {
            Text("• $line", style = MaterialTheme.typography.bodyMedium)
        }
    }
}

// Competitions

@Composable
fun CompetitionsScreen(state: AppState, nav: NavHostController) {
    var search by rememberSaveable { mutableStateOf("") }
    Screen("Competitions", state) {
        Load(state, "competitions", { state.service.listSeasons() }) { seasons ->
            LazyColumn {
                item { SearchField(search, { search = it }, "Competition name") }
                for (season in seasons.competitions) {
                    val comps = season.competitions.filter { search.isBlank() || SearchText.score(it.name, search) != null }
                    if (comps.isEmpty()) continue
                    item(key = season.slug) {
                        SectionHeader(if (season.current) "${season.season} (current)" else season.season)
                    }
                    items(comps, key = { "${season.slug}/${it.id}" }) { comp ->
                        ListItem(
                            headlineContent = { Text(comp.name) },
                            supportingContent = { Text("${comp.teams} teams · ${comp.results} results · ${comp.fixtures} fixtures") },
                            modifier = Modifier.clickable { nav.navigate(Routes.competition(comp.id)) },
                        )
                    }
                }
            }
        }
    }
}

private val fixtureTime = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)

@Composable
private fun FixtureRow(fixture: Fixture, onClick: (() -> Unit)? = null) {
    val modifier = if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier
    Column(modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        for (team in listOf(fixture.homeTeam, fixture.awayTeam)) {
            Row {
                Text(team.name, Modifier.weight(1f))
                Text(team.score, fontWeight = FontWeight.Bold)
            }
        }
        val time = Summaries.parse(fixture.dateTime)?.atZone(ZoneId.systemDefault())?.format(fixtureTime)
        Text(
            listOfNotNull(fixture.round, time).joinToString(" · "),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    HorizontalDivider()
}

@Composable
fun CompetitionScreen(state: AppState, nav: NavHostController, id: String) {
    Load(state, id, { state.service.competition(id) }) { file ->
        Screen(file.name, state, nav) {
            val results = file.fixtures.filter { it.isPlayed }.sortedByDescending { it.dateTime }
            val upcoming = file.fixtures.filter { !it.isPlayed }.sortedBy { it.dateTime }
            LazyColumn {
                file.ladder?.let { ladder ->
                    for (pool in ladder.ladderPools) {
                        item(key = "pool/${pool.id}") { SectionHeader(if (ladder.hasPools) pool.poolName else "Standings") }
                        items(pool.teams.sortedBy { it.position }, key = { "team/${pool.id}/${it.id}" }) { team ->
                            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
                                Text("${team.position.toInt()}", Modifier.width(28.dp))
                                Text(team.name, Modifier.weight(1f))
                                Text(
                                    "${team.matchesWon.toInt()}-${team.matchesLost.toInt()}-${team.matchesDrawn.toInt()}",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(end = 12.dp),
                                )
                                Text("${team.totalMatchPoints.toInt()}", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
                if (upcoming.isNotEmpty()) {
                    item(key = "fixtures") { SectionHeader("Fixtures") }
                    items(upcoming, key = { "f/${it.id}" }) { FixtureRow(it) }
                }
                if (results.isNotEmpty()) {
                    item(key = "results") { SectionHeader("Results") }
                    items(results, key = { "r/${it.id}" }) { fixture ->
                        FixtureRow(fixture) { nav.navigate(Routes.match(id, fixture.id)) }
                    }
                }
                val leaders = file.leaders?.players.orEmpty().take(10)
                if (leaders.isNotEmpty()) {
                    item(key = "leaders") { SectionHeader("Scoring Leaders") }
                    items(leaders, key = { "l/${it.team}/${it.playerId}" }) { leader ->
                        ListItem(
                            headlineContent = { Text(leader.name) },
                            supportingContent = { Text(leader.team) },
                            trailingContent = { Text("${leader.points} pts · ${leader.tries} T") },
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun MatchScreen(state: AppState, nav: NavHostController, competition: String, fixture: String) {
    Screen("Match", state, nav) {
        Load(state, "$competition/$fixture", { state.service.match(competition, fixture) }) { match ->
            LazyColumn {
                if (match.venue.isNotEmpty()) item { ListItem(headlineContent = { Text(match.venue) }, overlineContent = { Text("Venue") }) }
                item { SectionHeader("Events") }
                if (match.events.isEmpty()) item { Text("No events recorded.", Modifier.padding(16.dp)) }
                items(match.events) { event ->
                    ListItem(
                        leadingContent = { Text(event.minute?.let { "$it'" }.orEmpty(), Modifier.width(36.dp)) },
                        headlineContent = { Text(event.type) },
                        supportingContent = {
                            val who = event.player ?: listOfNotNull(event.on?.let { "$it on" }, event.off?.let { "$it off" })
                                .joinToString(", ")
                            if (who.isNotEmpty()) Text(who)
                        },
                        trailingContent = { Text(event.side?.replaceFirstChar { it.uppercase() }.orEmpty()) },
                    )
                }
                sheet("Home", match.sheets.home, nav)
                sheet("Away", match.sheets.away, nav)
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.sheet(title: String, sheet: MatchSheet, nav: NavHostController) {
    item { SectionHeader(title) }
    items(sheet.starters + sheet.substitutes) { player ->
        val linked = !player.withheld && player.id.isNotEmpty()
        ListItem(
            leadingContent = { Text(player.shirtNumber, Modifier.width(28.dp)) },
            headlineContent = { Text(player.name) },
            supportingContent = { if (player.position.isNotEmpty()) Text(player.position) },
            modifier = if (linked) Modifier.clickable { nav.navigate(Routes.player(player.id)) } else Modifier,
        )
    }
}
