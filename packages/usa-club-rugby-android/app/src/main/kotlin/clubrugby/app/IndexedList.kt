package clubrugby.app

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** A list of entries with the alphabetic quick navigation down its edge. [letterOf] names
 *  the index letter an entry is filed under, or null for one that isn't (a heading, a
 *  footer); the quick navigation jumps to the first entry under a letter. */
@Composable
fun <E> IndexedList(
    entries: List<E>,
    letterOf: (E) -> String?,
    modifier: Modifier = Modifier,
    state: LazyListState = rememberLazyListState(),
    bottomPadding: Boolean = false,
    content: @Composable (E) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val positions = LinkedHashMap<String, Int>()
    entries.forEachIndexed { index, entry -> letterOf(entry)?.let { positions.putIfAbsent(it, index) } }
    Box(modifier.fillMaxSize()) {
        LazyColumn(
            state = state,
            contentPadding = PaddingValues(bottom = if (bottomPadding) 88.dp else 0.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            itemsIndexed(entries) { _, entry -> content(entry) }
        }
        AlphabeticIndex(
            letters = positions.keys.toList(),
            onSelect = { letter -> positions[letter]?.let { scope.launch { state.scrollToItem(it) } } },
            modifier = Modifier.align(Alignment.CenterEnd),
        )
    }
}
