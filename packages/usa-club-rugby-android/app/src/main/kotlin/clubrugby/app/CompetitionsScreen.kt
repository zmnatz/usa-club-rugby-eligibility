package clubrugby.app

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.CompetitionSeason
import clubrugby.core.CompetitionSummary
import clubrugby.core.competitionSortKey
import clubrugby.core.searchedCompetitions

private fun CompetitionSeason.title() = if (current) "$season · Current" else season

/** Every competition for one season at a time, with a season menu and the A–Z index. */
@Composable
fun CompetitionsScreen(state: AppState, nav: NavHostController) {
    var search by rememberSaveable { mutableStateOf("") }
    var seasonSlug by rememberSaveable { mutableStateOf<String?>(null) }
    var menuOpen by rememberSaveable { mutableStateOf(false) }
    Load(state, "competitions", { state.service.listSeasons() }) { seasons ->
        val all = seasons.competitions
        val selected = all.firstOrNull { it.slug == seasonSlug } ?: all.firstOrNull { it.current } ?: all.firstOrNull()
        AppScreen(
            state,
            title = { TitleText("Competitions") },
            actions = {
                if (all.size > 1 && selected != null) {
                    Box {
                        TextButton(onClick = { menuOpen = true }) {
                            Icon(Icons.Default.DateRange, contentDescription = null)
                            Text(selected.season, modifier = Modifier.padding(start = 6.dp))
                        }
                        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                            for (season in all) {
                                DropdownMenuItem(
                                    text = { Text(season.title()) },
                                    onClick = { seasonSlug = season.slug; menuOpen = false },
                                )
                            }
                        }
                    }
                }
            },
        ) {
            val comps = searchedCompetitions(selected?.competitions.orEmpty(), search)
            val entries = buildList<CompetitionEntry> {
                if (selected != null && comps.isNotEmpty()) add(CompetitionEntry.Header(selected.title()))
                comps.forEach { add(CompetitionEntry.Row(it)) }
                if (comps.isEmpty() && search.isNotEmpty()) add(CompetitionEntry.Empty(search))
                if (comps.isNotEmpty()) add(CompetitionEntry.Footer)
            }
            Column(Modifier.fillMaxSize()) {
                SearchBox(search, { search = it }, "Competition name")
                Box(Modifier.weight(1f)) {
                    IndexedList(
                        entries,
                        letterOf = { (it as? CompetitionEntry.Row)?.let { row -> indexLetterOf(competitionSortKey(row.competition.name)) } },
                    ) { entry ->
                        when (entry) {
                            is CompetitionEntry.Header -> SectionHeader(entry.text)
                            is CompetitionEntry.Row -> ListItem(
                                leadingContent = { Icon(Icons.Default.Star, contentDescription = null) },
                                headlineContent = { Text(entry.competition.name) },
                                modifier = Modifier.clickable { nav.navigate(Routes.competition(entry.competition.id)) },
                            )
                            is CompetitionEntry.Empty -> Text(
                                "No results for \"${entry.query}\".",
                                modifier = Modifier.fillMaxWidth().padding(24.dp),
                                textAlign = TextAlign.Center,
                            )
                            CompetitionEntry.Footer -> AsOfFooter(state)
                        }
                    }
                }
            }
        }
    }
}

private sealed interface CompetitionEntry {
    data class Header(val text: String) : CompetitionEntry
    data class Row(val competition: CompetitionSummary) : CompetitionEntry
    data class Empty(val query: String) : CompetitionEntry
    data object Footer : CompetitionEntry
}
