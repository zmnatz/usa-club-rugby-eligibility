package clubrugby.app

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.VerticalDivider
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import clubrugby.core.ColumnSpec
import clubrugby.core.TeamScore
import clubrugby.core.VerdictStatus
import clubrugby.core.day
import clubrugby.core.shortName
import coil3.compose.AsyncImage
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.launch

// Shared pieces for the screens, made only of Material 3's own controls, in the same
// roles as the iOS app's Components.swift: a crest is an image, a status an icon in a
// color, a bottom bar a floating pill. What each screen shows comes from the shared
// layout rules in `clubrugby.core.Presentation`.

/** The site the app's data comes from, for Share links: the data URL without its `data`. */
object Site {
    private val origin = BuildConfig.DATA_URL.removeSuffix("/").removeSuffix("/data")

    /** A page of the site, e.g. `club/<key>/`. */
    fun url(path: String) = "$origin/$path"
}

/** Offers the same page on the site to share. */
fun Context.share(path: String) {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, Site.url(path))
    startActivity(Intent.createChooser(send, null))
}

/** A page's Share button. */
@Composable
fun ShareAction(path: String) {
    val context = LocalContext.current
    IconButton(onClick = { context.share(path) }) {
        Icon(Icons.Default.Share, contentDescription = "Share")
    }
}

/** A team's or club's crest, or a gray tile where it has none. */
@Composable
fun CrestImage(url: String?, size: Dp = 28.dp) {
    Box(
        Modifier.size(size).background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(size / 5)),
    ) {
        if (url != null) {
            AsyncImage(model = url, contentDescription = null, contentScale = ContentScale.Fit, modifier = Modifier.size(size))
        }
    }
}

private val Red = Color(0xFFC62828)
private val Orange = Color(0xFFEF6C00)
private val Blue = Color(0xFF1565C0)
private val Green = Color(0xFF2E7D32)

val VerdictStatus.icon: ImageVector
    get() = when (this) {
        VerdictStatus.Ineligible -> Icons.Default.Close
        VerdictStatus.Doubtful -> Icons.Default.Info
        VerdictStatus.Caution -> Icons.Default.Warning
        VerdictStatus.OnTrack -> Icons.Default.ArrowForward
        VerdictStatus.Eligible -> Icons.Default.CheckCircle
        VerdictStatus.Unknown -> Icons.Default.Info
    }

val VerdictStatus.tint: Color
    get() = when (this) {
        VerdictStatus.Ineligible, VerdictStatus.Doubtful -> Red
        VerdictStatus.Caution -> Orange
        VerdictStatus.OnTrack -> Blue
        VerdictStatus.Eligible -> Green
        VerdictStatus.Unknown -> Color.Gray
    }

/** A status as an icon in its color. */
@Composable
fun StatusIcon(status: VerdictStatus, size: Dp = 24.dp) {
    Icon(status.icon, contentDescription = status.title, tint = status.tint, modifier = Modifier.size(size))
}

/** A status as its icon and name. */
@Composable
fun StatusLabel(status: VerdictStatus) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(status.icon, contentDescription = null, tint = status.tint, modifier = Modifier.size(18.dp))
        Text(status.title)
    }
}

/** "Sat, Oct 24". */
fun clubrugby.core.Fixture.shortDate(): String? =
    day()?.format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault()))

/** One team's line in a result: crest and name (without its division suffix), its score
 *  bold when it won. */
@Composable
fun ScoreLine(team: TeamScore, against: TeamScore, crests: Map<String, String>) {
    val won = (team.score.toIntOrNull() ?: 0) > (against.score.toIntOrNull() ?: 0)
    val weight = if (won) FontWeight.Bold else FontWeight.Normal
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        CrestImage(crests[team.name], 22.dp)
        Text(
            shortName(team.name),
            fontWeight = if (won) FontWeight.SemiBold else FontWeight.Normal,
            maxLines = 1,
            modifier = Modifier.weight(1f).padding(start = 12.dp),
        )
        Text(team.score, fontWeight = weight)
    }
}

/** W, L or D in green, red or gray. */
@Composable
fun ResultMark(team: Int, opponent: Int) {
    val (letter, color) = when {
        team > opponent -> "W" to Green
        team < opponent -> "L" to Red
        else -> "D" to Color.Gray
    }
    Text(letter, color = color, fontWeight = FontWeight.Bold)
}

/** A list section's heading. */
@Composable
fun SectionHeader(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.titleSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 4.dp),
    )
}

/** Small print under a section. */
@Composable
fun Footnote(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = modifier.padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

/** How old the data is, under every list. */
@Composable
fun AsOfFooter(state: AppState) {
    val asOf = state.asOf
    Footnote(
        if (asOf != null) "Data as of $asOf. Updated nightly from the Rugby Xplorer match record."
        else "Data updates nightly from the Rugby Xplorer match record.",
    )
}

/** A search box above a list. */
@Composable
fun SearchBox(value: String, onChange: (String) -> Unit, prompt: String) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        placeholder = { Text(prompt) },
        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
        singleLine = true,
        shape = CircleShape,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

/** A screen: a top bar with a title (and a back arrow when it isn't a tab), pull to
 *  refresh, and an optional floating bar over the bottom of its content. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppScreen(
    state: AppState,
    nav: NavHostController? = null,
    title: @Composable () -> Unit,
    actions: @Composable () -> Unit = {},
    bottomBar: (@Composable () -> Unit)? = null,
    content: @Composable (PaddingValues) -> Unit,
) {
    val scope = rememberCoroutineScope()
    Scaffold(
        topBar = {
            TopAppBar(
                title = title,
                navigationIcon = {
                    if (nav != null) {
                        IconButton(onClick = { nav.popBackStack() }) {
                            Icon(Icons.Default.ArrowBack, contentDescription = "Back")
                        }
                    }
                },
                actions = { actions() },
            )
        },
        bottomBar = { bottomBar?.invoke() },
    ) { padding ->
        PullToRefreshBox(
            isRefreshing = state.isSyncing,
            onRefresh = { scope.launch { state.sync() } },
            modifier = Modifier.padding(padding).fillMaxSize(),
        ) { content(PaddingValues()) }
    }
}

/** The text title of a plain screen. */
@Composable
fun TitleText(text: String) = Text(text, maxLines = 1)

/** A title with a crest before it. */
@Composable
fun CrestTitle(text: String, crest: String?) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        CrestImage(crest, 28.dp)
        Text(text, maxLines = 1, modifier = Modifier.padding(start = 8.dp))
    }
}

/** A floating pill of options over the bottom of a screen, the Android counterpart of the
 *  iOS app's Liquid Glass bar: one segmented control (a standard Material 3 one) with the
 *  selected option marked. */
@Composable
fun <T> FloatingBar(options: List<T>, selected: T, label: (T) -> String, onSelect: (T) -> Unit) {
    Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
        Surface(shape = CircleShape, tonalElevation = 6.dp, shadowElevation = 6.dp) {
            SingleChoiceSegmentedButtonRow(Modifier.padding(6.dp)) {
                options.forEachIndexed { index, option ->
                    SegmentedButton(
                        selected = option == selected,
                        onClick = { onSelect(option) },
                        shape = SegmentedButtonDefaults.itemShape(index, options.size),
                        icon = {},
                        label = { Text(label(option), maxLines = 1) },
                    )
                }
            }
        }
    }
}

/** A row of options as one segmented control, for a screen's parts and filters. */
@Composable
fun <T> Segments(options: List<T>, selected: T?, label: (T) -> String, onSelect: (T) -> Unit) {
    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        options.forEachIndexed { index, option ->
            SegmentedButton(
                selected = option == selected,
                onClick = { onSelect(option) },
                shape = SegmentedButtonDefaults.itemShape(index, options.size),
                icon = {},
                label = { Text(label(option), maxLines = 1) },
            )
        }
    }
}

/** The alphabetic quick navigation down a list's trailing edge: tap or drag to a letter. */
@Composable
fun AlphabeticIndex(letters: List<String>, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    if (letters.size < 2) return
    var height by remember { mutableIntStateOf(1) }
    fun pick(y: Float) {
        val index = (y / height * letters.size).toInt().coerceIn(0, letters.lastIndex)
        onSelect(letters[index])
    }
    Column(
        modifier
            .fillMaxHeight()
            .padding(end = 2.dp)
            .onSizeChanged { height = it.height.coerceAtLeast(1) }
            .pointerInput(letters) { detectTapGestures { pick(it.y) } }
            .pointerInput(letters) {
                detectVerticalDragGestures(onDragStart = { pick(it.y) }) { change, _ -> pick(change.position.y) }
            },
        verticalArrangement = Arrangement.SpaceEvenly,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        for (letter in letters) {
            Text(
                letter,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.widthIn(min = 18.dp),
                textAlign = TextAlign.Center,
            )
        }
    }
}

/** A table with its first column pinned and the rest scrolling sideways, as the iOS
 *  app's standings and leaders tables are. */
@Composable
fun <T> PinnedTable(
    title: String,
    rows: List<T>,
    columns: List<ColumnSpec<T>>,
    leadingWidth: Dp,
    rowHeight: Dp,
    leading: @Composable (T) -> Unit,
) {
    val headerHeight = 30.dp
    Row(Modifier.fillMaxWidth()) {
        Column(Modifier.width(leadingWidth)) {
            Box(Modifier.height(headerHeight).padding(horizontal = 10.dp), contentAlignment = Alignment.CenterStart) {
                Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            HorizontalDivider()
            for (row in rows) {
                Box(Modifier.height(rowHeight).padding(horizontal = 10.dp), contentAlignment = Alignment.CenterStart) {
                    leading(row)
                }
                HorizontalDivider()
            }
        }
        VerticalDivider(Modifier.height(headerHeight + 1.dp + (rowHeight + 1.dp) * rows.size))
        Row(Modifier.horizontalScroll(rememberScrollState())) {
            for (column in columns) {
                Column(Modifier.widthIn(min = 40.dp), horizontalAlignment = Alignment.End) {
                    Box(
                        Modifier.height(headerHeight).padding(horizontal = 8.dp)
                            .semantics { contentDescription = column.title },
                        contentAlignment = Alignment.CenterEnd,
                    ) {
                        Text(
                            column.label,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    HorizontalDivider()
                    for (row in rows) {
                        Box(Modifier.height(rowHeight).padding(horizontal = 8.dp), contentAlignment = Alignment.CenterEnd) {
                            Text(
                                column.value(row),
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = if (column.isTotal) FontWeight.SemiBold else FontWeight.Normal,
                            )
                        }
                        HorizontalDivider()
                    }
                }
            }
        }
    }
}

/** Dims a row for a game the player was named for but didn't play. */
fun Modifier.dimmed(dim: Boolean): Modifier = if (dim) alpha(0.6f) else this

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
