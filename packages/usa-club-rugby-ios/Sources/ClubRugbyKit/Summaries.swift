import Foundation

/// Short spoken and written answers, for Siri dialogs and Shortcuts results. Each says how
/// old the data is, since a verdict is only as fresh as the last nightly run.
public enum Summaries {
  /// "Dec 19", from a published time.
  public static func asOf(_ generatedAt: String) -> String {
    guard let date = PublishedDate.parse(generatedAt) else { return generatedAt }
    return date.formatted(.dateTime.month(.abbreviated).day())
  }

  /// One line for a player's verdict on a side.
  public static func verdictLine(_ verdict: Verdict, side: String) -> String {
    let matches = verdict.participation == 1 ? "1 match" : "\(verdict.participation) matches"
    var line = "\(side): \(verdict.status.title) (\(matches))"
    let detail: [String] =
      switch verdict.status {
      case .ineligible: verdict.reasons
      case .doubtful: verdict.doubts.isEmpty ? verdict.reasons : verdict.doubts
      case .caution: verdict.cautions
      case .onTrack: verdict.pending
      case .eligible, .unknown: []
      }
    if let first = detail.first { line += ": \(first)" }
    return line
  }

  public static func player(_ profile: ClubRugby.PlayerProfile) -> String {
    let header = "\(profile.name), as of \(asOf(profile.generatedAt))"
    guard !profile.clubs.isEmpty else { return "\(header): no verdicts this season." }
    let clubs = profile.clubs.map { club in
      "\(club.club.name). " + club.sides.map { verdictLine($0.verdict, side: $0.label) }.joined(separator: ". ")
    }
    return "\(header). " + clubs.joined(separator: " ")
  }

  public static func club(_ name: String, _ file: VerdictsFile, status: VerdictStatus? = nil) -> String {
    let header = "\(name), as of \(asOf(file.generatedAt))"
    guard !file.sides.isEmpty else { return "\(header): no sides match." }
    let sides = file.sides.map { side -> String in
      if let status {
        let names = side.players.map(\.name)
        let list = names.isEmpty ? "none" : names.prefix(10).joined(separator: ", ")
        let more = names.count > 10 ? " and \(names.count - 10) more" : ""
        return "\(side.label) \(status.title.lowercased()): \(list)\(more)."
      }
      let summary = side.summary
      let ineligible = summary.total - summary.eligible
      return
        "\(side.label): \(summary.eligible) of \(summary.total) eligible, \(ineligible) ineligible, \(summary.caution) in caution."
    }
    return "\(header). " + sides.joined(separator: " ")
  }

  public static func competition(_ file: CompetitionFile, now: Date = .now) -> String {
    var parts = ["\(file.name) (\(file.season))."]
    if let pool = file.ladder?.ladderPools.first {
      let top = pool.teams.sorted { $0.position < $1.position }.prefix(3)
        .map { "\(Int($0.position)). \($0.name) \(Int($0.totalMatchPoints)) pts" }
      if !top.isEmpty { parts.append("Top: " + top.joined(separator: ", ") + ".") }
    }
    let upcoming = file.fixtures.filter { !$0.isPlayed && ($0.date ?? .distantPast) >= now }
      .sorted { $0.dateTime < $1.dateTime }
    if let next = upcoming.first {
      let when = next.date?.formatted(.dateTime.month(.abbreviated).day()) ?? next.dateTime
      parts.append("Next: \(next.homeTeam.name) v \(next.awayTeam.name), \(when).")
    }
    return parts.joined(separator: " ")
  }

  public static func match(_ match: MatchDetail, fixture: Fixture? = nil) -> String {
    var parts: [String] = []
    if let fixture {
      parts.append(
        "\(fixture.homeTeam.name) \(fixture.homeTeam.score), \(fixture.awayTeam.name) \(fixture.awayTeam.score).")
    }
    let tries = match.events.filter { $0.kind == "score" && $0.type.localizedCaseInsensitiveContains("try") }
      .compactMap(\.player)
    if !tries.isEmpty { parts.append("Tries: " + tries.joined(separator: ", ") + ".") }
    let cards = match.events.filter { $0.kind == "card" }.compactMap { event in
      event.player.map { "\($0) (\(event.type))" }
    }
    if !cards.isEmpty { parts.append("Cards: " + cards.joined(separator: ", ") + ".") }
    if parts.isEmpty { parts.append("No events recorded.") }
    return parts.joined(separator: " ")
  }
}
