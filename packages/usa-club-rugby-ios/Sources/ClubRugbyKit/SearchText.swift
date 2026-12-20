import Foundation

/// Name matching for search and for Siri: case and accent blind, and tolerant of word
/// order and partial words ("mcphet chris" finds "Christian McPhetridge").
public enum SearchText {
  public static func normalize(_ text: String) -> String {
    text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
      .replacingOccurrences(of: "’", with: "'")
      .split(whereSeparator: \.isWhitespace)
      .joined(separator: " ")
  }

  /// How well `name` matches `query`: lower is better, nil for no match.
  public static func score(name: String, query: String) -> Int? {
    let name = normalize(name)
    let query = normalize(query)
    guard !query.isEmpty else { return nil }
    if name == query { return 0 }
    if name.hasPrefix(query) { return 1 }
    let words = name.split(separator: " ")
    let terms = query.split(separator: " ")
    if terms.allSatisfy({ term in words.contains { $0.hasPrefix(term) } }) { return 2 }
    if name.contains(query) { return 3 }
    return nil
  }

  /// The items whose name matches, best first, then by name.
  public static func rank<Item>(
    _ items: some Sequence<Item>, query: String, name: (Item) -> String, limit: Int
  ) -> [Item] {
    items
      .compactMap { item in score(name: name(item), query: query).map { (item, $0, name(item)) } }
      .sorted { ($0.1, $0.2) < ($1.1, $1.2) }
      .prefix(limit)
      .map(\.0)
  }
}
