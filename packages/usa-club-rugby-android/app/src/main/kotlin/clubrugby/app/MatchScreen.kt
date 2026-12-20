package clubrugby.app

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.Fixture
import clubrugby.core.MatchDetail
import clubrugby.core.MatchEvent
import clubrugby.core.MatchSheet
import clubrugby.core.SheetPlayer
import clubrugby.core.TeamScore
import clubrugby.core.crests
import clubrugby.core.eventDetail
import clubrugby.core.shirtNumber
import clubrugby.core.shortName
import kotlinx.coroutines.launch

private val pages = listOf("Away", "Timeline", "Home")

/** One played match: away v home with the date at the top, then a swipeable timeline
 *  flanked by the away and home lineup cards. Tapping a team, or the control under the
 *  header, goes to that page. */
@Composable
fun MatchScreen(state: AppState, nav: NavHostController, competition: String, fixture: String) {
    val pager = rememberPagerState(initialPage = 1) { pages.size }
    val scope = rememberCoroutineScope()
    fun show(page: Int) {
        scope.launch { pager.animateScrollToPage(page) }
    }
    Load(
        state, "$competition/$fixture",
        {
            val service = state.service
            Triple(service.competition(competition), service.match(competition, fixture), service.teamCrests())
        },
    ) { (file, match, clubCrests) ->
        val crests = file.crests(clubCrests)
        val game = file.fixtures.firstOrNull { it.id == fixture }
        AppScreen(
            state, nav,
            title = { TitleText(game?.let { "${shortName(it.awayTeam.name)} v ${shortName(it.homeTeam.name)}" } ?: "Match") },
            actions = { ShareAction("competition/$competition/$fixture/") },
        ) {
            Column(Modifier.fillMaxSize()) {
                Header(game, match, file.name, crests, pager.currentPage, ::show) {
                    nav.navigate(Routes.competition(competition))
                }
                Segments(pages.indices.toList(), pager.currentPage, { pages[it] }, ::show)
                HorizontalPager(pager, Modifier.weight(1f).fillMaxWidth()) { page ->
                    when (page) {
                        0 -> SheetCard(match.sheets.away, nav)
                        1 -> TimelineCard(match.events, game)
                        else -> SheetCard(match.sheets.home, nav)
                    }
                }
            }
        }
    }
}

@Composable
private fun Header(
    game: Fixture?,
    match: MatchDetail,
    competitionName: String,
    crests: Map<String, String>,
    page: Int,
    show: (Int) -> Unit,
    openCompetition: () -> Unit,
) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (game != null) {
            val away = game.awayTeam.score.toIntOrNull()
            val home = game.homeTeam.score.toIntOrNull()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                TeamColumn(game.awayTeam, crests[game.awayTeam.name], (away ?: 0) < (home ?: 0), page == 0, Modifier.weight(1f)) { show(0) }
                TeamColumn(game.homeTeam, crests[game.homeTeam.name], (home ?: 0) < (away ?: 0), page == 2, Modifier.weight(1f)) { show(2) }
            }
        }
        val details = listOfNotNull(game?.round, game?.shortDate()).joinToString(" · ")
        if (details.isNotEmpty()) {
            Text(details, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (match.venue.isNotEmpty()) {
            Text(match.venue, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        TextButton(onClick = openCompetition) {
            Icon(Icons.Default.Star, contentDescription = null, modifier = Modifier.size(16.dp))
            Text(competitionName, maxLines = 1, modifier = Modifier.padding(start = 6.dp))
        }
    }
}

/** A team in the header: crest, score and name, outlined when its lineup is showing. */
@Composable
private fun TeamColumn(
    team: TeamScore,
    crest: String?,
    lost: Boolean,
    selected: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
        border = BorderStroke(1.5.dp, if (selected) MaterialTheme.colorScheme.primary else Color.Transparent),
        modifier = modifier,
    ) {
        Column(Modifier.padding(horizontal = 6.dp, vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            CrestImage(crest, 36.dp)
            Text(
                team.score,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = if (lost) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
            Text(
                team.name,
                style = MaterialTheme.typography.titleSmall,
                textAlign = TextAlign.Center,
                maxLines = 2,
            )
        }
    }
}

@Composable
private fun TimelineCard(events: List<MatchEvent>, fixture: Fixture?) {
    LazyColumn(Modifier.fillMaxSize()) {
        if (events.isEmpty()) item { Footnote("No events recorded.") }
        items(events.size) { index ->
            val event = events[index]
            ListItem(
                leadingContent = {
                    val (icon, tint) = when (event.kind) {
                        "score" -> Icons.Default.CheckCircle to Color(0xFF2E7D32)
                        "miss" -> Icons.Default.Close to Color.Gray
                        "card" -> Icons.Default.Warning to
                            if (event.type.contains("red", ignoreCase = true)) Color(0xFFC62828) else Color(0xFFF9A825)
                        "substitution" -> Icons.Default.Refresh to Color.Gray
                        else -> Icons.Default.Info to Color.Gray
                    }
                    Icon(icon, contentDescription = null, tint = tint)
                },
                headlineContent = { Text(event.type) },
                supportingContent = { Text(eventDetail(event, fixture)) },
            )
        }
    }
}

@Composable
private fun SheetCard(sheet: MatchSheet, nav: NavHostController) {
    LazyColumn(Modifier.fillMaxSize()) {
        if (sheet.starters.isEmpty() && sheet.substitutes.isEmpty()) item { Footnote("No lineup recorded.") }
        items(sheet.starters.size) { PlayerRow(sheet.starters[it], nav) }
        if (sheet.substitutes.isNotEmpty()) item { SectionHeader("Replacements") }
        items(sheet.substitutes.size) { PlayerRow(sheet.substitutes[it], nav) }
    }
}

@Composable
private fun PlayerRow(player: SheetPlayer, nav: NavHostController) {
    val open = if (!player.withheld && player.id.isNotEmpty()) {
        Modifier.clickable { nav.navigate(Routes.player(player.id)) }
    } else {
        Modifier
    }
    ListItem(
        leadingContent = {
            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.size(32.dp)) {
                Box(contentAlignment = Alignment.Center) {
                    Text(shirtNumber(player.shirtNumber)?.toString() ?: "", style = MaterialTheme.typography.labelLarge)
                }
            }
        },
        headlineContent = { Text(player.name, maxLines = 1) },
        trailingContent = {
            if (player.cameOn == true) {
                Icon(Icons.Default.KeyboardArrowUp, contentDescription = "Sub", tint = Color(0xFF2E7D32))
            }
        },
        modifier = open,
    )
}
