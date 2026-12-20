package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.Club
import clubrugby.core.ClubRugby
import clubrugby.core.Crest
import clubrugby.core.PLAYER_SEARCH_MINIMUM
import clubrugby.core.searchedClubs

/** Clubs and players in one list. With nothing typed it lists every club; as you type it
 *  narrows the clubs and, from two letters, adds the players whose names match. */
@Composable
fun SearchScreen(state: AppState, nav: NavHostController, initial: String) {
    var query by rememberSaveable(initial) { mutableStateOf(initial) }
    AppScreen(state, title = { TitleText("Club Rugby") }) {
        Load(state, "clubs", { state.service.listClubs() }) { list ->
            val text = query.trim()
            val clubs = searchedClubs(list.clubs, text)
            val players by produceState<List<ClubRugby.PlayerMatch>>(emptyList(), text, state.revision) {
                value = if (text.length >= PLAYER_SEARCH_MINIMUM) {
                    runCatching { state.service.searchPlayers(text) }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }
            }
            val clubNames = list.clubs.associate { it.key to it.name }
            val entries = buildList<SearchEntry> {
                if (players.isNotEmpty()) {
                    add(SearchEntry.Header("Players"))
                    players.forEach { add(SearchEntry.PlayerRow(it)) }
                }
                if (clubs.isEmpty() && players.isEmpty() && text.isNotEmpty()) add(SearchEntry.Empty(text))
                if (clubs.isNotEmpty()) {
                    add(SearchEntry.Header(if (text.isEmpty()) "${list.season} Clubs" else "Clubs"))
                    clubs.forEach { add(SearchEntry.ClubRow(it)) }
                    add(SearchEntry.Footer)
                }
            }
            Column(Modifier.fillMaxSize()) {
                SearchBox(query, { query = it }, "Clubs and players")
                Box(Modifier.weight(1f)) {
                    IndexedList(
                        entries,
                        letterOf = { (it as? SearchEntry.ClubRow)?.let { row -> indexLetterOf(row.club.name) } },
                    ) { entry ->
                        when (entry) {
                            is SearchEntry.Header -> SectionHeader(entry.text)
                            is SearchEntry.PlayerRow -> ListItem(
                                leadingContent = { Icon(Icons.Default.Person, contentDescription = null) },
                                headlineContent = { Text(entry.match.name) },
                                supportingContent = {
                                    Text(entry.match.clubs.joinToString(", ") { clubNames[it] ?: it })
                                },
                                modifier = Modifier.clickable { nav.navigate(Routes.player(entry.match.id)) },
                            )
                            is SearchEntry.ClubRow -> ListItem(
                                leadingContent = { CrestImage(Crest.url(entry.club.crest)) },
                                headlineContent = { Text(entry.club.name) },
                                trailingContent = {
                                    Text(entry.club.sides.joinToString(" · ") { it.label })
                                },
                                modifier = Modifier.clickable { nav.navigate(Routes.club(entry.club.key)) },
                            )
                            is SearchEntry.Empty -> Text(
                                "No results for \"${entry.query}\".",
                                modifier = Modifier.fillMaxWidth().padding(24.dp),
                                textAlign = TextAlign.Center,
                            )
                            SearchEntry.Footer -> AsOfFooter(state)
                        }
                    }
                }
            }
        }
    }
}

private sealed interface SearchEntry {
    data class Header(val text: String) : SearchEntry
    data class PlayerRow(val match: ClubRugby.PlayerMatch) : SearchEntry
    data class ClubRow(val club: Club) : SearchEntry
    data class Empty(val query: String) : SearchEntry
    data object Footer : SearchEntry
}

internal fun indexLetterOf(sortKey: String) = clubrugby.core.indexLetter(sortKey)
