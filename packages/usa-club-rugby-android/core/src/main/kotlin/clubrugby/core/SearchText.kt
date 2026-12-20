package clubrugby.core

import java.text.Normalizer
import java.util.Locale

/** Name matching for search and the Assistant: case and accent blind, and tolerant of word
 *  order and partial words ("mcphet chris" finds "Christian McPhetridge"). */
object SearchText {
    private val marks = Regex("\\p{M}+")
    private val spaces = Regex("\\s+")

    fun normalize(text: String): String =
        marks.replace(Normalizer.normalize(text, Normalizer.Form.NFD), "")
            .lowercase(Locale.ROOT)
            .replace('’', '\'')
            .trim()
            .replace(spaces, " ")

    /** How well [name] matches [query]: lower is better, null for no match. */
    fun score(name: String, query: String): Int? {
        val n = normalize(name)
        val q = normalize(query)
        if (q.isEmpty()) return null
        if (n == q) return 0
        if (n.startsWith(q)) return 1
        val words = n.split(' ')
        if (q.split(' ').all { term -> words.any { it.startsWith(term) } }) return 2
        if (n.contains(q)) return 3
        return null
    }

    /** The items whose name matches, best first, then by name. */
    fun <T> rank(items: Iterable<T>, query: String, limit: Int, name: (T) -> String): List<T> =
        items.mapNotNull { item -> score(name(item), query)?.let { Triple(item, it, name(item)) } }
            .sortedWith(compareBy({ it.second }, { it.third }))
            .take(limit)
            .map { it.first }
}
