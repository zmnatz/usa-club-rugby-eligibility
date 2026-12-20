package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.ClubRugby
import clubrugby.core.Crest
import clubrugby.core.GameFilter
import clubrugby.core.day
import clubrugby.core.dayLabel
import clubrugby.core.notes

/** One player: their team and totals at the top, then each side they could play for with its
 *  verdict, the matches they were named for on that side, by opponent, and the verdict's
 *  notes below. The segmented control filters the matches. */
@Composable
fun PlayerScreen(state: AppState, nav: NavHostController, id: String) {
    var filter by rememberSaveable { mutableStateOf(GameFilter.All) }
    Load(
        state, id,
        {
            val service = state.service
            val games = service.playerGames(id)
            PlayerData(service.player(id), games, service.playerPoints(id, games), service.teamCrests())
        },
    ) { data ->
        val visible = data.games.filter { filter.includes(it) }
        AppScreen(
            state, nav,
            title = { TitleText(data.profile.name) },
            actions = { ShareAction("player/$id/") },
        ) {
            LazyColumn {
                if (data.profile.clubs.isNotEmpty() || data.games.isNotEmpty()) {
                    item { Overview(data) }
                    item { Segments(GameFilter.entries, filter, { it.title }, { filter = it }) }
                }
                for (entry in data.profile.clubs) {
                    for (side in entry.sides) {
                        item {
                            val title = if (data.profile.clubs.size > 1) "${entry.club.name} ${side.label}" else side.label
                            Row(
                                Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(title, style = MaterialTheme.typography.titleSmall)
                                Text("—")
                                StatusLabel(side.verdict.verdictStatus)
                            }
                        }
                        val games = visible.filter { it.club.key == entry.club.key && it.side == side.label }
                        items(games.size) { GameRow(games[it], data.crests, nav) }
                        item {
                            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                                for (note in side.verdict.notes) {
                                    Text(
                                        note,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }
                val listed = data.profile.clubs.flatMap { entry -> entry.sides.map { "${entry.club.key}/${it.label}" } }.toSet()
                val others = visible.filter { "${it.club.key}/${it.side.orEmpty()}" !in listed }
                if (others.isNotEmpty()) {
                    item { SectionHeader("Other matches") }
                    items(others.size) { GameRow(others[it], data.crests, nav) }
                }
                if (data.profile.clubs.isEmpty() && data.games.isEmpty()) {
                    item {
                        Text(
                            "No matches or verdicts this season.",
                            modifier = Modifier.fillMaxWidth().padding(24.dp),
                            textAlign = TextAlign.Center,
                        )
                    }
                }
                item { AsOfFooter(state) }
            }
        }
    }
}

private class PlayerData(
    val profile: ClubRugby.PlayerProfile,
    val games: List<ClubRugby.PlayerGame>,
    val points: Int,
    val crests: Map<String, String>,
)

/** The top of the page: the player's club with its crest and sides, then Pts, Started, Subs. */
@Composable
private fun Overview(data: PlayerData) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        for (entry in data.profile.clubs) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                CrestImage(Crest.url(entry.club.crest), 44.dp)
                Column {
                    Text(entry.club.name, style = MaterialTheme.typography.titleMedium)
                    Text(
                        entry.sides.joinToString(" · ") { it.label },
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        if (data.games.isNotEmpty()) {
            Row(Modifier.fillMaxWidth()) {
                Stat(data.points, "Pts", Modifier.weight(1f))
                Stat(data.games.count { it.role == ClubRugby.GameRole.Started }, "Started", Modifier.weight(1f))
                Stat(data.games.count { it.role == ClubRugby.GameRole.Sub }, "Subs", Modifier.weight(1f))
            }
        }
        HorizontalDivider()
    }
}

/** One number in the overview: its value over its label. */
@Composable
private fun Stat(value: Int, label: String, modifier: Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("$value", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** A game in a player's list: the opponent and result, when and how they took part. A game
 *  with a result opens its match. */
@Composable
private fun GameRow(game: ClubRugby.PlayerGame, crests: Map<String, String>, nav: NavHostController) {
    val score = game.score
    val open = if (score != null) {
        Modifier.clickable { nav.navigate(Routes.match(game.fixture.compId, game.fixture.id)) }
    } else {
        Modifier
    }
    ListItem(
        leadingContent = { CrestImage(crests[game.opponent]) },
        headlineContent = { Text("${if (game.isHome) "vs" else "at"} ${game.opponent}") },
        supportingContent = {
            val parts = listOfNotNull(
                game.fixture.day()?.let(::dayLabel),
                if (game.side == null) game.teamName else null,
                game.role.title,
            ).joinToString(" · ")
            if (score == null) {
                Text(parts)
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("$parts · ${score.first}–${score.second}")
                    ResultMark(score.first, score.second)
                }
            }
        },
        modifier = open.dimmed(game.role == ClubRugby.GameRole.Unused),
    )
}
