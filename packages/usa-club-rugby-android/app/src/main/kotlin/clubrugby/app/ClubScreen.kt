package clubrugby.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import kotlin.math.atan2
import kotlin.math.hypot
import kotlinx.coroutines.launch
import clubrugby.core.Club
import clubrugby.core.Crest
import clubrugby.core.Fixture
import clubrugby.core.Verdict
import clubrugby.core.VerdictSide
import clubrugby.core.VerdictStatus
import clubrugby.core.VerdictsFile
import clubrugby.core.SearchText
import clubrugby.core.competitionGroups
import clubrugby.core.dayLabel
import clubrugby.core.day
import clubrugby.core.lastNameOrder
import clubrugby.core.shortName

/** One club: a tab row of its Results and one roster for each of its divisions, which swipe
 *  as pages. Results are its teams' fixtures; a roster opens with a donut of its players by
 *  status and lists them by last name. A status chosen from the donut, its chips or the
 *  top bar's menu filters the list, and the search box narrows it. */
@Composable
fun ClubScreen(state: AppState, nav: NavHostController, key: String) {
    var focus by rememberSaveable { mutableStateOf<VerdictStatus?>(null) }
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
            actions = {
                if (pager.currentPage > 0) StatusMenu(focus) { focus = it }
                ShareAction("club/$key/")
            },
        ) {
            Column(Modifier.fillMaxSize()) {
                ScrollableTabRow(selectedTabIndex = pager.currentPage, edgePadding = 0.dp) {
                    for (index in 0..sides.size) {
                        Tab(
                            selected = pager.currentPage == index,
                            onClick = { scope.launch { pager.animateScrollToPage(index) } },
                            text = {
                                Text(
                                    when {
                                        index == 0 -> "Results"
                                        sides.size > 1 -> sides[index - 1].label
                                        else -> "Roster"
                                    },
                                )
                            },
                        )
                    }
                }
                SearchBox(search, { search = it }, if (pager.currentPage == 0) "Teams and competitions" else "Players")
                HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth()) { page ->
                    if (page == 0) {
                        LazyColumn { resultsSections(data, search, nav, state) }
                    } else {
                        Roster(sides[page - 1], data.file.season, focus, { focus = it }, search, nav, state)
                    }
                }
            }
        }
    }
}

/** The top bar's menu for filtering a roster to one status, or All. */
@Composable
private fun StatusMenu(focus: VerdictStatus?, onFocus: (VerdictStatus?) -> Unit) {
    var open by remember { mutableStateOf(false) }
    IconButton(onClick = { open = true }) {
        Icon(Icons.Default.MoreVert, contentDescription = "Filter")
    }
    DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
        for (status in listOf<VerdictStatus?>(null) + VerdictStatus.entries.filter { it != VerdictStatus.Unknown }.reversed()) {
            DropdownMenuItem(
                text = { Text(status?.title ?: "All") },
                leadingIcon = { RadioButton(selected = focus == status, onClick = null) },
                onClick = {
                    onFocus(status)
                    open = false
                },
            )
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
private fun LazyListScope.resultsSections(data: ClubData, search: String, nav: NavHostController, state: AppState) {
    for (clubSide in data.club.sides) {
        val teamFixtures = data.fixtures.filter {
            it.homeTeam.name == clubSide.teamName || it.awayTeam.name == clubSide.teamName
        }.filter {
            search.isBlank() || it.homeTeam.name.contains(search, ignoreCase = true) ||
                it.awayTeam.name.contains(search, ignoreCase = true) || it.compName.contains(search, ignoreCase = true)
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
    data class Breakdown(val side: VerdictSide) : RosterEntry
    data class Player(val verdict: Verdict) : RosterEntry
    data object Empty : RosterEntry
    data class Footer(val teamName: String, val season: String) : RosterEntry
}

/** One side's roster: a donut of its players by status, then the players by last name, each
 *  as their name and status, filtered to the chosen status and by the search box. */
@Composable
private fun Roster(
    side: VerdictSide,
    season: String,
    focus: VerdictStatus?,
    onFocus: (VerdictStatus?) -> Unit,
    search: String,
    nav: NavHostController,
    state: AppState,
) {
    val players = side.players
        .filter { focus == null || it.verdictStatus == focus }
        .filter { search.isBlank() || SearchText.score(it.name, search) != null }
        .sortedBy { lastNameOrder(it.name) }
    val entries = buildList<RosterEntry> {
        add(RosterEntry.Breakdown(side))
        players.forEach { add(RosterEntry.Player(it)) }
        if (players.isEmpty() && search.isNotBlank()) add(RosterEntry.Empty)
        add(RosterEntry.Footer(side.teamName, season))
    }
    IndexedList(
        entries,
        letterOf = { (it as? RosterEntry.Player)?.let { row -> indexLetterOf(lastNameOrder(row.verdict.name)) } },
    ) { entry ->
        when (entry) {
            is RosterEntry.Breakdown -> StatusBreakdown(entry.side, focus) { onFocus(if (focus == it) null else it) }
            is RosterEntry.Player -> ListItem(
                leadingContent = { StatusIcon(entry.verdict.verdictStatus) },
                headlineContent = { Text(entry.verdict.name) },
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

/** A donut of a side's players by status, the eligible count in its middle, with a chip for
 *  each status. Tapping a slice or a chip picks that status; the others dim. */
@Composable
private fun StatusBreakdown(side: VerdictSide, focus: VerdictStatus?, onPick: (VerdictStatus) -> Unit) {
    val counts = side.players.groupingBy { it.verdictStatus }.eachCount()
    val statuses = VerdictStatus.entries.filter { (counts[it] ?: 0) > 0 }
    if (statuses.isEmpty()) return
    val total = statuses.sumOf { counts[it] ?: 0 }
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier.size(150.dp).pointerInput(statuses, counts) {
                detectTapGestures { tap ->
                    val dx = tap.x - size.width / 2f
                    val dy = tap.y - size.height / 2f
                    val radius = hypot(dx, dy)
                    if (radius < size.width * 0.28f || radius > size.width / 2f) return@detectTapGestures
                    // Degrees clockwise from the top, as the slices are drawn.
                    val degrees = (Math.toDegrees(atan2(dy, dx).toDouble()) + 90 + 360) % 360
                    var running = 0f
                    for (status in statuses) {
                        running += 360f * (counts[status] ?: 0) / total
                        if (degrees <= running) {
                            onPick(status)
                            break
                        }
                    }
                }
            },
            contentAlignment = Alignment.Center,
        ) {
            Canvas(Modifier.fillMaxSize().padding(10.dp)) {
                val stroke = Stroke(width = size.minDimension * 0.18f)
                var start = -90f
                for (status in statuses) {
                    val sweep = 360f * (counts[status] ?: 0) / total
                    drawArc(
                        color = status.tint.copy(alpha = if (focus == null || focus == status) 1f else 0.3f),
                        startAngle = start + 1f,
                        sweepAngle = (sweep - 2f).coerceAtLeast(1f),
                        useCenter = false,
                        style = stroke,
                    )
                    start += sweep
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("${side.summary.eligible}", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("eligible", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            for (status in statuses) {
                FilterChip(
                    selected = focus == status,
                    onClick = { onPick(status) },
                    label = { Text("${counts[status]} ${status.title}") },
                    leadingIcon = { Icon(status.icon, contentDescription = null, tint = status.tint, modifier = Modifier.size(18.dp)) },
                )
            }
        }
    }
}
