package clubrugby.app

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import androidx.navigation.navDeepLink

/** Where a screen leads, as navigation routes and the deep links that open them. */
object Routes {
    const val CLUBS = "clubs"
    const val SEARCH = "search"
    const val COMPETITIONS = "competitions"
    fun club(key: String) = "club/$key"
    fun player(id: String) = "player/$id"
    fun competition(id: String) = "competition/$id"
    fun match(competition: String, fixture: String) = "match/$competition/$fixture"
}

private data class Tab(val route: String, val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab(Routes.CLUBS, "Clubs", Icons.Default.Home),
    Tab(Routes.SEARCH, "Players", Icons.Default.Search),
    @Suppress("DEPRECATION") Tab(Routes.COMPETITIONS, "Competitions", Icons.Default.List),
)

@Composable
fun ClubRugbyNavigation(state: AppState, onController: (NavHostController) -> Unit) {
    val nav = rememberNavController()
    LaunchedEffect(nav) { onController(nav) }
    LaunchedEffect(Unit) { state.start() }
    val entry by nav.currentBackStackEntryAsState()
    val current = entry?.destination?.route?.substringBefore('?')

    Scaffold(
        bottomBar = {
            NavigationBar {
                for (tab in tabs) {
                    NavigationBarItem(
                        selected = current == tab.route,
                        onClick = {
                            nav.navigate(tab.route) {
                                popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(tab.icon, contentDescription = null) },
                        label = { Text(tab.label) },
                    )
                }
            }
        },
    ) { padding ->
        NavHost(nav, startDestination = Routes.CLUBS, modifier = Modifier.padding(padding)) {
            composable(Routes.CLUBS, deepLinks = listOf(navDeepLink { uriPattern = "clubrugby://clubs" })) {
                ClubsScreen(state, nav)
            }
            composable(
                "${Routes.SEARCH}?q={q}",
                arguments = listOf(navArgument("q") { type = NavType.StringType; defaultValue = "" }),
                deepLinks = listOf(
                    navDeepLink { uriPattern = "clubrugby://search?q={q}" },
                    navDeepLink { uriPattern = "clubrugby://search" },
                ),
            ) { SearchScreen(state, nav, it.arguments?.getString("q").orEmpty()) }
            composable(
                Routes.COMPETITIONS,
                deepLinks = listOf(navDeepLink { uriPattern = "clubrugby://competitions" }),
            ) { CompetitionsScreen(state, nav) }
            composable("club/{key}", deepLinks = listOf(navDeepLink { uriPattern = "clubrugby://club/{key}" })) {
                ClubScreen(state, nav, it.arguments?.getString("key").orEmpty())
            }
            composable("player/{id}", deepLinks = listOf(navDeepLink { uriPattern = "clubrugby://player/{id}" })) {
                PlayerScreen(state, nav, it.arguments?.getString("id").orEmpty())
            }
            composable(
                "competition/{id}",
                deepLinks = listOf(navDeepLink { uriPattern = "clubrugby://competition/{id}" }),
            ) { CompetitionScreen(state, nav, it.arguments?.getString("id").orEmpty()) }
            composable("match/{competition}/{fixture}") {
                MatchScreen(
                    state, nav,
                    it.arguments?.getString("competition").orEmpty(),
                    it.arguments?.getString("fixture").orEmpty(),
                )
            }
        }
    }
}
