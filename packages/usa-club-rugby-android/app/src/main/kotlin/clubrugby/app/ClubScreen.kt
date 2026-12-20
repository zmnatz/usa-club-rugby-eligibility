package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import clubrugby.core.Club
import clubrugby.core.Crest
import clubrugby.core.Fixture
import clubrugby.core.StatusFilter
import clubrugby.core.Verdict
import clubrugby.core.VerdictSide
import clubrugby.core.VerdictStatus
import clubrugby.core.VerdictsFile
import clubrugby.core.SearchText
import clubrugby.core.competitionGroups
import clubrugby.core.dayLabel
import clubrugby.core.day
import clubrugby.core.lastNameOrder
import clubrugby.core.rosterDetail
import clubrugby.core.shortName

/** One club: its teams and their results, grouped by competition, and one roster for each
 *  of its divisions: how many are eligible, then its players by last name, filtered by
 *  category as on the site. The pages (Results, then each division) swipe, and the floating
 *  bar shows and sets the one in view. */
@Composable
fun ClubScreen(state: AppState, nav: NavHostController, key: String) {
    var category by rememberSaveable { mutableStateOf(StatusFilter.All) }
    var search by rememberSaveable { mutableStateOf("") }
    Load(
        state, key,
        {
            val service = state.service
            ClubData(service.club(key), service.clubEligibility(key), service.clubFixtures(key), service.teamCrests())
        },
    ) { data ->
        val sides = data.file.sides
        val pager = rememberPagerState { 1 + sides.size }
        val scope = rememberCoroutineScope()
        AppScreen(
            state, nav,
            title = { CrestTitle(data.club.name, Crest.url(data.club.crest)) },
            actions = { ShareAction("club/$key/") },
            bottomBar = {
                FloatingBar(
                    options = (0..sides.size).toList(),
                    selected = pager.currentPage,
                    label = { index ->
                        when {
                            index == 0 -> "Results"
                            sides.size > 1 -> sides[index - 1].label
                            else -> "Roster"
                        }
                    },
                    onSelect = { index -> scope.launch { pager.animateScrollToPage(index) } },
                )
            },
        ) {
            Column(Modifier.fillMaxSize()) {
                // Searching the players only makes sense on a roster.
                if (pager.currentPage > 0) SearchBox(search, { search = it }, "Players")
                HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth()) { page ->
                    if (page == 0) {
                        LazyColumn { resultsSections(data, nav, state) }
                    } else {
                        Roster(sides[page - 1], data.file.season, category, { category = it }, search, nav, state)
                    }
                }
            }
        }
    }
}

private class ClubData(
    val club: Club,
    val file: VerdictsFile,
    val fixtures: List<Fixture>,
    val crests: Map<String, String>,
)

/** The Results part: one section per team, its fixtures grouped by competition — a link to
 *  the competition, its results (each leading to its match), then what's to come. */
private fun LazyListScope.resultsSections(data: ClubData, nav: NavHostController, state: AppState) {
    for (clubSide in data.club.sides) {
        val teamFixtures = data.fixtures.filter {
            it.homeTeam.name == clubSide.teamName || it.awayTeam.name == clubSide.teamName
        }
        val groups = competitionGroups(teamFixtures)
        item { SectionHeader("${shortName(clubSide.teamName)} ${clubSide.label}") }
        if (groups.isEmpty()) item { Footnote("No fixtures this season.") }
        for (group in groups) {
            item {
                ListItem(
                    leadingContent = { Icon(Icons.Default.Star, contentDescription = null) },
                    headlineContent = { Text(group.name, style = MaterialTheme.typography.bodyMedium) },
                    modifier = Modifier.clickable { nav.navigate(Routes.competition(group.id)) },
                )
            }
            items(group.played.size) { index ->
                val fixture = group.played[index]
                Column(
                    Modifier.fillMaxWidth()
                        .clickable { nav.navigate(Routes.match(fixture.compId, fixture.id)) }
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                ) {
                    ScoreLine(fixture.homeTeam, fixture.awayTeam, data.crests)
                    ScoreLine(fixture.awayTeam, fixture.homeTeam, data.crests)
                    fixture.day()?.let {
                        Text(
                            dayLabel(it),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(start = 34.dp),
                        )
                    }
                }
            }
            items(group.upcoming.size) { index ->
                val fixture = group.upcoming[index]
                ListItem(
                    leadingContent = { CrestImage(data.crests[fixture.homeTeam.name]) },
                    headlineContent = { Text("${shortName(fixture.homeTeam.name)} v ${shortName(fixture.awayTeam.name)}") },
                    trailingContent = { fixture.day()?.let { Text(dayLabel(it)) } },
                )
            }
        }
    }
    item { AsOfFooter(state) }
}

private sealed interface RosterEntry {
    data class Verdicts(val side: VerdictSide) : RosterEntry
    data class Filter(val selected: StatusFilter) : RosterEntry
    data class Player(val verdict: Verdict) : RosterEntry
    data object Empty : RosterEntry
    data class Footer(val teamName: String, val season: String) : RosterEntry
}

/** One side's roster: its eligible count, then its players by last name, filtered by
 *  category and the search box. */
@Composable
private fun Roster(
    side: VerdictSide,
    season: String,
    category: StatusFilter,
    onCategory: (StatusFilter) -> Unit,
    search: String,
    nav: NavHostController,
    state: AppState,
) {
    val players = side.players
        .filter { category.includes(it.verdictStatus) }
        .filter { search.isBlank() || SearchText.score(it.name, search) != null }
        .sortedBy { lastNameOrder(it.name) }
    val entries = buildList<RosterEntry> {
        add(RosterEntry.Verdicts(side))
        add(RosterEntry.Filter(category))
        players.forEach { add(RosterEntry.Player(it)) }
        if (players.isEmpty() && search.isNotBlank()) add(RosterEntry.Empty)
        add(RosterEntry.Footer(side.teamName, season))
    }
    IndexedList(
        entries,
        letterOf = { (it as? RosterEntry.Player)?.let { row -> indexLetterOf(lastNameOrder(row.verdict.name)) } },
    ) { entry ->
        when (entry) {
            is RosterEntry.Verdicts -> {
                val counts = entry.side.players.groupingBy { it.verdictStatus }.eachCount()
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Row {
                        Text("Eligible", modifier = Modifier.weight(1f))
                        Text("${entry.side.summary.eligible} of ${entry.side.summary.total}", fontWeight = FontWeight.SemiBold)
                    }
                    LinearProgressIndicator(
                        progress = { entry.side.summary.eligible.toFloat() / maxOf(entry.side.summary.total, 1) },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                    )
                    for (status in VerdictStatus.entries.filter { (counts[it] ?: 0) > 0 }) {
                        Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.weight(1f)) { StatusLabel(status) }
                            Text("${counts[status]}")
                        }
                    }
                }
            }
            is RosterEntry.Filter -> Segments(StatusFilter.entries, entry.selected, { it.title }, onCategory)
            is RosterEntry.Player -> ListItem(
                leadingContent = { StatusIcon(entry.verdict.verdictStatus) },
                headlineContent = { Text(entry.verdict.name) },
                supportingContent = { Text(entry.verdict.rosterDetail(side.label)) },
                modifier = Modifier.clickable { nav.navigate(Routes.player(entry.verdict.playerId)) },
            )
            RosterEntry.Empty -> Text(
                "No players match \"$search\".",
                modifier = Modifier.fillMaxWidth().padding(24.dp),
                textAlign = TextAlign.Center,
            )
            is RosterEntry.Footer -> {
                Footnote("${entry.teamName} · ${entry.season}")
                AsOfFooter(state)
            }
        }
    }
}
