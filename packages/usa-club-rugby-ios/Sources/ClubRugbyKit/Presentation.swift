import Foundation

// What the screens show, decided without any view code: names, titles, groupings, sort
// order, filters and table columns. The Android app has the same functions in
// `clubrugby.core.Presentation` (Presentation.kt), and `presentation.json` in
// `packages/native-fixtures` holds the answers both must give, so the two apps lay out
// the same data the same way and only the controls differ.

// MARK: - Names

/// A team's name without its division suffix, e.g. "Chicago Griffins" for "Chicago Griffins MD1".
/// Stacked suffixes come off too: "Buffalo MD3 2nd" becomes "Buffalo".
public func shortName(_ team: String) -> String {
  var words = team.split(separator: " ").map(String.init)
  while words.count > 1, let last = words.last,
    last.contains(where: \.isNumber) || last == "XV"
  {
    words.removeLast()
  }
  return words.joined(separator: " ")
}

/// A name's sort key by last name, then the whole name: "aguilar alan" for "Alan Aguilar".
public func lastNameOrder(_ name: String) -> String {
  let words = name.split(separator: " ")
  guard let last = words.last else { return name }
  return ([last] + words.dropLast()).joined(separator: " ").lowercased()
}

/// A competition's name without any leading year or season, e.g. "2027 Midwest Men's D1"
/// as "Midwest Men's D1", matching how the published list is sorted.
public func competitionSortKey(_ name: String) -> String {
  let stripped = name.replacingOccurrences(
    of: #"^\s*(?:19|20)\d{2}(?:\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2}))?\s*[-–:]?\s*"#,
    with: "",
    options: .regularExpression
  )
  return stripped.isEmpty ? name : stripped
}

// MARK: - Search

/// Players are searched by name from this many letters, so one letter doesn't list everyone.
public let playerSearchMinimum = 2

/// The clubs matching what was typed, by name.
public func searchedClubs(_ clubs: [Club], query: String) -> [Club] {
  clubs
    .filter { query.isEmpty || SearchText.score(name: $0.name, query: query) != nil }
    .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
}

/// The competitions matching what was typed, sorted by name without its year.
public func searchedCompetitions(_ competitions: [CompetitionSummary], query: String) -> [CompetitionSummary] {
  competitions
    .filter { query.isEmpty || SearchText.score(name: $0.name, query: query) != nil }
    .sorted {
      competitionSortKey($0.name).localizedStandardCompare(competitionSortKey($1.name)) == .orderedAscending
    }
}

// MARK: - Alphabetic index

/// The letter a list's section index files a sort key under: A to Z, or # for anything else.
public func indexLetter(_ key: String) -> String {
  let letter = key.prefix(1).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).uppercased()
  return ("A"..."Z").contains(letter) && letter.count == 1 ? letter : "#"
}

/// Items, already sorted, in runs by the index letter of their sort key, for a list's
/// quick navigation.
public func lettered<T>(_ items: [T], by key: (T) -> String) -> [(letter: String, items: [T])] {
  var runs: [(letter: String, items: [T])] = []
  for item in items {
    let letter = indexLetter(key(item))
    if runs.last?.letter == letter { runs[runs.count - 1].items.append(item) } else { runs.append((letter, [item])) }
  }
  return runs
}

// MARK: - Dates

private let monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/// "Oct 3".
public func dayLabel(_ date: Date, calendar: Calendar = .current) -> String {
  let parts = calendar.dateComponents([.month, .day], from: date)
  return "\(monthNames[(parts.month ?? 1) - 1]) \(parts.day ?? 1)"
}

/// A round's title with its date: "Round 7 · Oct 3", or the span when its games
/// were played over several days ("Round 1 · Oct 3–4", "Round 1 · Sep 26 – Oct 24").
public func roundTitle(_ round: String, games: [Fixture], calendar: Calendar = .current) -> String {
  let days = Set(games.compactMap { $0.date.map { calendar.startOfDay(for: $0) } }).sorted()
  guard let first = days.first, let last = days.last else { return round }
  if first == last { return "\(round) · \(dayLabel(first, calendar: calendar))" }
  let a = calendar.dateComponents([.year, .month], from: first)
  let b = calendar.dateComponents([.year, .month], from: last)
  if a.year == b.year, a.month == b.month {
    return "\(round) · \(dayLabel(first, calendar: calendar))–\(calendar.component(.day, from: last))"
  }
  return "\(round) · \(dayLabel(first, calendar: calendar)) – \(dayLabel(last, calendar: calendar))"
}

/// Fixtures grouped by round, in the order they come.
public func rounds(_ fixtures: [Fixture]) -> [(String, [Fixture])] {
  var order: [String] = []
  var groups: [String: [Fixture]] = [:]
  for fixture in fixtures {
    let round = fixture.round ?? "Other"
    if groups[round] == nil { order.append(round) }
    groups[round, default: []].append(fixture)
  }
  return order.map { ($0, groups[$0] ?? []) }
}

// MARK: - Filters

/// The site's status filter on a roster (`StatusFilter` in the data package).
public enum StatusFilter: String, CaseIterable, Identifiable, Sendable {
  case all, eligible, warning, ineligible

  public var id: String { rawValue }
  public var title: String { rawValue.capitalized }

  public func includes(_ status: VerdictStatus) -> Bool {
    switch self {
    case .all: true
    case .eligible: status == .eligible
    case .warning: status == .onTrack || status == .caution
    case .ineligible: status == .ineligible || status == .doubtful
    }
  }
}

/// The match-type filter on a player's matches.
public enum GameFilter: String, CaseIterable, Identifiable, Sendable {
  case all, played, started, sub

  public var id: String { rawValue }

  public var title: String {
    switch self {
    case .all: "All"
    case .played: "Played"
    case .started: "Started"
    case .sub: "Subs"
    }
  }

  public func includes(_ game: ClubRugby.PlayerGame) -> Bool {
    switch self {
    case .all: true
    case .played: game.role != .unused
    case .started: game.role == .started
    case .sub: game.role == .sub
    }
  }
}

// MARK: - Rosters and players

extension Verdict {
  /// The player's matches on every side that has any, named by side in order: "6 D1, 2 D3 matches",
  /// so a verdict that rests on another side's matches says where they were.
  public func matchesBySide(_ label: String) -> String {
    let counts = ([(label, participation)] + otherSides.map { ($0.label, $0.participation) })
      .filter { $0.1 > 0 }
      .sorted { $0.0.localizedStandardCompare($1.0) == .orderedAscending }
    guard !counts.isEmpty else { return "No matches" }
    let total = counts.reduce(0) { $0 + $1.1 }
    return counts.map { "\($0.1) \($0.0)" }.joined(separator: ", ") + (total == 1 ? " match" : " matches")
  }

  /// A roster row's second line: matches by side and the main reason for the status.
  public func rosterDetail(side: String) -> String {
    let matches = matchesBySide(side)
    guard let reason = (reasons + doubts + cautions + pending).first else { return matches }
    return "\(matches) · \(reason)"
  }

  /// The verdict's reasons, doubts, cautions and pending notes, each once: the same
  /// sentence can be both a doubt and pending.
  public var notes: [String] {
    var seen = Set<String>()
    return (reasons + doubts + cautions + pending).filter { seen.insert($0).inserted }
  }
}

/// One team's fixtures in one competition: played newest first, then to come.
public struct CompetitionGroup: Identifiable, Sendable {
  public let id: String
  public let name: String
  public let played: [Fixture]
  public let upcoming: [Fixture]
}

/// A team's fixtures by competition, by competition name.
public func competitionGroups(_ fixtures: [Fixture]) -> [CompetitionGroup] {
  var groups: [CompetitionGroup] = []
  for (compId, games) in Dictionary(grouping: fixtures, by: \.compId) {
    groups.append(
      CompetitionGroup(
        id: compId,
        name: games.first?.compName ?? compId,
        played: games.filter(\.isPlayed).sorted { $0.dateTime > $1.dateTime },
        upcoming: games.filter { !$0.isPlayed }.sorted { $0.dateTime < $1.dateTime }
      ))
  }
  return groups.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
}

// MARK: - Competitions

extension CompetitionFile {
  /// Each team's crest: its own from the ladder, else its club's.
  public func crests(fallback: [String: URL]) -> [String: URL] {
    var crests = fallback
    for pool in ladder?.ladderPools ?? [] {
      for team in pool.teams {
        if let url = Crest.url(team.crest) { crests[team.name] = url }
      }
    }
    return crests
  }
}

extension Ladder {
  public var nonEmptyPools: [LadderPool] { ladderPools.filter { !$0.teams.isEmpty } }
}

/// A pool's heading, or nil for the one table of a competition with no pools.
public func poolTitle(_ pool: LadderPool, totalPools: Int) -> String? {
  guard totalPools > 1 || pool.poolName != "pool-default" else { return nil }
  return pool.poolName == "pool-default" ? "Table" : pool.poolName
}

/// A table figure: whole numbers without a decimal point.
public func formatNumber(_ value: Double) -> String {
  value.rounded() == value ? "\(Int(value))" : value.formatted()
}

/// A column of a standings or leaders table.
public struct ColumnSpec<Row>: Identifiable, Sendable {
  public let label: String
  public let title: String
  public var isTotal = false
  public let value: @Sendable (Row) -> String

  public var id: String { label }

  public init(label: String, title: String, isTotal: Bool = false, value: @escaping @Sendable (Row) -> String) {
    self.label = label
    self.title = title
    self.isTotal = isTotal
    self.value = value
  }
}

public let standingsColumns: [ColumnSpec<LadderTeam>] = [
  ColumnSpec(label: "W", title: "Won") { formatNumber($0.matchesWon) },
  ColumnSpec(label: "D", title: "Drawn") { formatNumber($0.matchesDrawn) },
  ColumnSpec(label: "L", title: "Lost") { formatNumber($0.matchesLost) },
  ColumnSpec(label: "P", title: "Competition points", isTotal: true) { formatNumber($0.totalMatchPoints) },
  ColumnSpec(label: "PD", title: "Points difference") { formatNumber($0.pointsDifference) },
]

public let leaderColumns: [ColumnSpec<ScoringLeader>] = [
  ColumnSpec(label: "Pts", title: "Points", isTotal: true) { "\($0.points)" },
  ColumnSpec(label: "T", title: "Tries") { "\($0.tries)" },
  ColumnSpec(label: "C", title: "Conversions") { "\($0.conversions)" },
  ColumnSpec(label: "P", title: "Penalty goals") { "\($0.penaltyGoals)" },
  ColumnSpec(label: "DG", title: "Drop goals") { "\($0.dropGoals)" },
]

// MARK: - Matches

/// A timeline row's second line: when, who and for which team,
/// e.g. "12' · Rashad Finley · Cincinnati Wolfhounds".
public func eventDetail(_ event: MatchEvent, fixture: Fixture?) -> String {
  let who: String? =
    if let on = event.on, let off = event.off { "\(on) on for \(off)" } else { event.player }
  let team: String? =
    switch event.side {
    case "home": fixture.map { shortName($0.homeTeam.name) }
    case "away": fixture.map { shortName($0.awayTeam.name) }
    default: nil
    }
  return [event.minute.map { "\($0)'" }, who, team].compactMap { $0 }.joined(separator: " · ")
}

/// The shirt number to show for a team sheet row, when it is one.
public func shirtNumber(_ text: String) -> Int? {
  guard let value = Int(text), (0...50).contains(value) else { return nil }
  return value
}
