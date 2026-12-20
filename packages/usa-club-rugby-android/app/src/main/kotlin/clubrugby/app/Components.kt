package clubrugby.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import clubrugby.core.VerdictStatus
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.launch

/** A screen with a title, a back arrow when it isn't a tab, and pull to refresh. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Screen(
    title: String,
    state: AppState,
    nav: NavHostController? = null,
    content: @Composable () -> Unit,
) {
    val scope = rememberCoroutineScope()
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(title, maxLines = 1) },
                navigationIcon = {
                    if (nav != null) {
                        IconButton(onClick = { nav.popBackStack() }) {
                            @Suppress("DEPRECATION")
                            Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                        }
                    }
                },
            )
        },
    ) { padding ->
        PullToRefreshBox(
            isRefreshing = state.isSyncing,
            onRefresh = { scope.launch { state.sync() } },
            modifier = Modifier.padding(padding).fillMaxSize(),
        ) { content() }
    }
}

/** Loads a value for a screen, showing progress and errors, and reloading when the data on
 *  the device changes. */
@Composable
fun <T> Load(state: AppState, key: Any, load: suspend () -> T, content: @Composable (T) -> Unit) {
    var result by remember(key) { mutableStateOf<Result<T>?>(null) }
    var attempt by remember(key) { mutableIntStateOf(0) }
    LaunchedEffect(key, state.revision, attempt) {
        result = try {
            Result.success(load())
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (error: Exception) {
            Result.failure(error)
        }
    }
    val current = result
    when {
        current == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        current.isSuccess -> content(current.getOrThrow())
        else -> Column(
            Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text("Couldn't load", style = MaterialTheme.typography.titleMedium)
            Text(current.exceptionOrNull()?.message.orEmpty())
            Button(onClick = { attempt++ }) { Text("Try again") }
        }
    }
}

/** A verdict status as a colored label. */
@Composable
fun StatusBadge(status: VerdictStatus) {
    val color = when (status) {
        VerdictStatus.Ineligible -> Color(0xFFC62828)
        VerdictStatus.Doubtful -> Color(0xFF6A1B9A)
        VerdictStatus.Caution -> Color(0xFFEF6C00)
        VerdictStatus.OnTrack -> Color(0xFF1565C0)
        VerdictStatus.Eligible -> Color(0xFF2E7D32)
        VerdictStatus.Unknown -> Color.Gray
    }
    Surface(
        color = color,
        contentColor = Color.White,
        shape = MaterialTheme.shapes.small,
        modifier = Modifier.semantics { contentDescription = "Status: ${status.title}" },
    ) {
        Text(
            status.title,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
        )
    }
}

/** How old the data is, under every list. */
@Composable
fun AsOfFooter(state: AppState) {
    val asOf = state.asOf
    Text(
        if (asOf != null) "Data as of $asOf. Updated nightly from the Rugby Xplorer match record."
        else "Data updates nightly from the Rugby Xplorer match record.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(16.dp),
    )
}
