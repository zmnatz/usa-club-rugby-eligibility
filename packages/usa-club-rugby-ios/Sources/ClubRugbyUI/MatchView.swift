import ClubRugbyKit
import SwiftUI

/// One played match: the score, then its events or either team sheet.
struct MatchView: View {
  enum Part: String, CaseIterable, Identifiable {
    case events = "Timeline", home = "Home", away = "Away"
    var id: Self { self }
  }

  let competition: String
  let fixture: String
  @Environment(AppModel.self) private var model
  @State private var part: Part = .events

  var body: some View {
    let service = model.service
    Loader(id: "\(competition)/\(fixture)") {
      (
        try await service.competition(id: competition),
        try await service.match(competition: competition, fixture: fixture),
        try await service.teamCrests()
      )
    } content: { (file: CompetitionFile, match: MatchDetail, clubCrests: [String: URL]) in
      let crests = file.crests(fallback: clubCrests)
      let game = file.fixtures.first { $0.id == fixture }
      List {
        Section {
          if let game {
            teamLine(game.homeTeam, crests: crests)
            teamLine(game.awayTeam, crests: crests)
          }
          if let when = game?.shortDate {
            LabeledContent { Text(when) } label: { Label(game?.round ?? "Date", systemImage: "calendar") }
          }
          if !match.venue.isEmpty {
            LabeledContent { Text(match.venue) } label: { Label("Venue", systemImage: "mappin.and.ellipse") }
          }
          NavigationLink(value: Route.competition(competition)) {
            Label(file.name, systemImage: "trophy")
          }
        }
        Section {
          Picker("Show", selection: $part) {
            ForEach(Part.allCases) { Text($0.rawValue).tag($0) }
          }
          .pickerStyle(.segmented)
        }
        switch part {
        case .events: Timeline(events: match.events, fixture: game)
        case .home: Sheet(sheet: match.sheets.home)
        case .away: Sheet(sheet: match.sheets.away)
        }
      }
      .navigationTitle(game.map { "\(shortName($0.homeTeam.name)) v \(shortName($0.awayTeam.name))" } ?? "Match")
      .toolbarTitleDisplayMode(.inline)
      .shareToolbar("competition/\(competition)/\(fixture)/")
    }
  }

  private func teamLine(_ team: TeamScore, crests: [String: URL]) -> some View {
    LabeledContent {
      Text(team.score).font(.title2.bold()).monospacedDigit().foregroundStyle(.primary)
    } label: {
      Label {
        Text(team.name).font(.headline)
      } icon: {
        crestImage(crests[team.name], size: 36)
      }
    }
  }
}

/// A team's name without its division suffix, e.g. "Chicago Griffins" for "Chicago Griffins MD1".
func shortName(_ team: String) -> String {
  let words = team.split(separator: " ")
  guard let last = words.last, words.count > 1, last.contains(where: \.isNumber) else { return team }
  return words.dropLast().joined(separator: " ")
}

private struct Timeline: View {
  let events: [MatchEvent]
  let fixture: Fixture?

  var body: some View {
    Section {
      if events.isEmpty {
        Text("No events recorded.").foregroundStyle(.secondary)
      }
      ForEach(Array(events.enumerated()), id: \.offset) { _, event in
        Label {
          Text(event.type)
          Text(detail(event))
        } icon: {
          Image(systemName: symbol(event)).foregroundStyle(color(event))
        }
      }
    }
  }

  /// When, who and for which team, e.g. "12' · Rashad Finley · Cincinnati Wolfhounds".
  private func detail(_ event: MatchEvent) -> String {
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

  private func symbol(_ event: MatchEvent) -> String {
    switch event.kind {
    case "score": event.type.localizedCaseInsensitiveContains("try") ? "figure.rugby" : "scope"
    case "miss": "xmark.circle"
    case "card": "rectangle.portrait.fill"
    case "substitution": "arrow.left.arrow.right"
    default: "circle"
    }
  }

  private func color(_ event: MatchEvent) -> Color {
    switch event.kind {
    case "score": .green
    case "card": event.type.localizedCaseInsensitiveContains("red") ? .red : .yellow
    default: .secondary
    }
  }
}

private struct Sheet: View {
  let sheet: MatchSheet

  var body: some View {
    section("Starters", sheet.starters)
    section("Replacements", sheet.substitutes)
  }

  @ViewBuilder
  private func section(_ title: String, _ players: [SheetPlayer]) -> some View {
    if !players.isEmpty {
      Section(title) {
        ForEach(Array(players.enumerated()), id: \.offset) { _, player in
          if player.withheld || player.id.isEmpty {
            row(player)
          } else {
            NavigationLink(value: Route.player(player.id)) { row(player) }
          }
        }
      }
    }
  }

  private func row(_ player: SheetPlayer) -> some View {
    LabeledContent {
      if player.cameOn == true {
        Image(systemName: "arrow.up.circle.fill").foregroundStyle(.green).accessibilityLabel("Sub")
      }
    } label: {
      Label {
        Text(player.name)
        if !player.position.isEmpty { Text(player.position) }
      } icon: {
        Image(systemName: Int(player.shirtNumber).map { "\($0).circle" } ?? "circle")
      }
    }
  }
}
