import ClubRugbyKit
import SwiftUI

/// One played match: away v home with date at top, then a swipeable timeline flanked by
/// the away and home lineup cards.
struct MatchView: View {
  private enum Page: Hashable {
    case away, timeline, home
  }

  let competition: String
  let fixture: String
  @Environment(AppModel.self) private var model
  @State private var page: Page = .timeline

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
      VStack(spacing: 0) {
        header(game: game, match: match, competitionName: file.name, crests: crests)
        Picker("Show", selection: $page.animation()) {
          Text("Away").tag(Page.away)
          Text("Timeline").tag(Page.timeline)
          Text("Home").tag(Page.home)
        }
        .pickerStyle(.segmented)
        .padding(.horizontal)
        .padding(.bottom, 8)
        TabView(selection: $page) {
          SheetCard(sheet: match.sheets.away)
            .tag(Page.away)
          TimelineCard(events: match.events, fixture: game)
            .tag(Page.timeline)
          SheetCard(sheet: match.sheets.home)
            .tag(Page.home)
        }
        #if os(iOS)
          .tabViewStyle(.page(indexDisplayMode: .never))
        #endif
      }
      #if os(iOS)
        .background(Color(.systemGroupedBackground))
      #endif
      .navigationTitle(game.map { "\(shortName($0.awayTeam.name)) v \(shortName($0.homeTeam.name))" } ?? "Match")
      .toolbarTitleDisplayMode(.inline)
      .shareToolbar("competition/\(competition)/\(fixture)/")
    }
    .hidesTabBar()
  }

  private func header(game: Fixture?, match: MatchDetail, competitionName: String, crests: [String: URL]) -> some View {
    VStack(spacing: 8) {
      if let game {
        let awayScore = Int(game.awayTeam.score)
        let homeScore = Int(game.homeTeam.score)
        HStack(alignment: .top, spacing: 12) {
          teamColumn(
            game.awayTeam,
            crest: crests[game.awayTeam.name],
            lost: (awayScore ?? 0) < (homeScore ?? 0),
            side: .away
          )
          teamColumn(
            game.homeTeam,
            crest: crests[game.homeTeam.name],
            lost: (homeScore ?? 0) < (awayScore ?? 0),
            side: .home
          )
        }
      }
      VStack(spacing: 2) {
        if let when = game?.shortDate {
          Text([game?.round, when].compactMap { $0 }.joined(separator: " · "))
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
        if !match.venue.isEmpty {
          Text(match.venue)
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        NavigationLink(value: Route.competition(competition)) {
          Label(competitionName, systemImage: "trophy")
            .font(.caption)
            .lineLimit(1)
        }
        .padding(.top, 2)
      }
      .multilineTextAlignment(.center)
    }
    .padding(.horizontal)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity)
  }

  private func teamColumn(_ team: TeamScore, crest: URL?, lost: Bool, side: Page) -> some View {
    let selected = page == side
    return Button {
      withAnimation { page = side }
    } label: {
      VStack(spacing: 4) {
        crestImage(crest, size: 36)
        Text(team.score)
          .font(.title2.bold())
          .monospacedDigit()
          .foregroundStyle(lost ? .secondary : .primary)
        Text(team.name)
          .font(.subheadline.weight(.medium))
          .multilineTextAlignment(.center)
          .lineLimit(2)
      }
      .padding(.horizontal, 6)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity)
      .background(selected ? Color.accentColor.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 12))
      .overlay(
        RoundedRectangle(cornerRadius: 12)
          .stroke(selected ? Color.accentColor : Color.clear, lineWidth: 1.5)
      )
      .contentShape(RoundedRectangle(cornerRadius: 12))
    }
    .buttonStyle(.plain)
  }
}

/// A team's name without its division suffix, e.g. "Chicago Griffins" for "Chicago Griffins MD1".
/// Stacked suffixes come off too: "Buffalo MD3 2nd" becomes "Buffalo".
func shortName(_ team: String) -> String {
  var words = team.split(separator: " ").map(String.init)
  while words.count > 1, let last = words.last,
    last.contains(where: \.isNumber) || last == "XV"
  {
    words.removeLast()
  }
  return words.joined(separator: " ")
}

private struct TimelineCard: View {
  let events: [MatchEvent]
  let fixture: Fixture?

  var body: some View {
    List {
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
    .contentMargins(.top, 4, for: .scrollContent)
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

private struct SheetCard: View {
  let sheet: MatchSheet

  var body: some View {
    List {
      if sheet.starters.isEmpty, sheet.substitutes.isEmpty {
        Section {
          Text("No lineup recorded.").foregroundStyle(.secondary)
        }
      }
      section(nil, sheet.starters)
      section("Replacements", sheet.substitutes)
    }
    .contentMargins(.top, 4, for: .scrollContent)
  }

  @ViewBuilder
  private func section(_ title: String?, _ players: [SheetPlayer]) -> some View {
    if !players.isEmpty {
      Section {
        ForEach(Array(players.enumerated()), id: \.offset) { _, player in
          if player.withheld || player.id.isEmpty {
            row(player)
          } else {
            NavigationLink(value: Route.player(player.id)) { row(player) }
          }
        }
      } header: {
        if let title { Text(title) }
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
        Text(player.name).lineLimit(1)
      } icon: {
        Image(systemName: shirtSymbol(player.shirtNumber))
      }
    }
  }

  private func shirtSymbol(_ number: String) -> String {
    guard let value = Int(number), (0...50).contains(value) else { return "circle" }
    return "\(value).circle"
  }
}
