import ClubRugbyKit
import SwiftUI

/// One player: their team and totals at the top, then each side they could play for with
/// its verdict, the matches they were named for on that side, by opponent, and the
/// verdict's notes below.
struct PlayerView: View {
  let id: String
  @Environment(AppModel.self) private var model
  @State private var roleFilter: GameFilter = .all

  var body: some View {
    let service = model.service
    Loader(id: id) {
      let games = try await service.playerGames(id: id)
      return (
        try await service.player(id: id), games, await service.playerPoints(id: id, games: games),
        try await service.teamCrests())
    } content: { (profile: ClubRugby.PlayerProfile, games: [ClubRugby.PlayerGame], points: Int, crests: [String: URL]) in
      let visibleGames = games.filter { roleFilter.includes($0) }
      List {
        if !profile.clubs.isEmpty || !games.isEmpty {
          Section {
            ForEach(profile.clubs) { entry in
              HStack(spacing: 12) {
                crestImage(Crest.url(entry.club.crest), size: 44)
                VStack(alignment: .leading, spacing: 2) {
                  Text(entry.club.name).font(.headline)
                  Text(entry.sides.map(\.label).joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                }
              }
              .padding(.vertical, 4)
            }
            if !games.isEmpty {
              HStack(spacing: 0) {
                stat(points, "Pts")
                Divider()
                stat(games.filter { $0.role == .started }.count, "Started")
                Divider()
                stat(games.filter { $0.role == .sub }.count, "Subs")
              }
              .padding(.vertical, 4)
            }
          }
        }
        ForEach(profile.clubs) { entry in
          ForEach(entry.sides) { side in
            SideSection(
              title: profile.clubs.count > 1 ? "\(entry.club.name) \(side.label)" : side.label,
              verdict: side.verdict,
              games: visibleGames.filter { $0.club.key == entry.club.key && $0.side == side.label },
              crests: crests
            )
          }
        }
        let listed = Set(profile.clubs.flatMap { entry in entry.sides.map { "\(entry.club.key)/\($0.label)" } })
        let others = visibleGames.filter { !listed.contains("\($0.club.key)/\($0.side ?? "")") }
        if !others.isEmpty {
          Section("Other matches") {
            ForEach(others) { GameLink(game: $0, crest: crests[$0.opponent]) }
          }
        }
        if profile.clubs.isEmpty, games.isEmpty {
          ContentUnavailableView("No matches", systemImage: "sportscourt", description: Text("No matches or verdicts this season."))
        }
        Section {} footer: { AsOfFooter() }
      }
      .navigationTitle(profile.name)
      .safeAreaInset(edge: .bottom, spacing: 0) {
        Picker("Show", selection: $roleFilter) {
          ForEach(GameFilter.allCases) { Text($0.title).tag($0) }
        }
        .pickerStyle(.segmented)
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
      }
      .shareToolbar("player/\(id)/")
    }
    .hidesTabBar()
    .refreshable { await model.sync() }
  }

  /// One number in the overview at the top: its value over its label.
  private func stat(_ value: Int, _ label: String) -> some View {
    VStack(spacing: 2) {
      Text("\(value)").font(.title3.weight(.semibold)).monospacedDigit()
      Text(label).font(.caption).foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
    .accessibilityLabel("\(value) \(label)")
  }
}

/// One side a player could play for: its verdict in the header, their matches on it, and
/// the verdict's notes in the footer.
private struct SideSection: View {
  let title: String
  let verdict: Verdict
  let games: [ClubRugby.PlayerGame]
  let crests: [String: URL]

  var body: some View {
    Section {
      ForEach(games) { GameLink(game: $0, crest: crests[$0.opponent]) }
    } header: {
      HStack(spacing: 6) {
        Text(title)
        Text("—")
        Image(systemName: verdict.status.symbol).foregroundStyle(verdict.status.color)
        Text(verdict.status.title)
      }
    } footer: {
      VStack(alignment: .leading, spacing: 4) {
        ForEach(verdict.notes, id: \.self) { Text($0) }
      }
    }
  }

}

/// A game row that opens the match when it has a result.
private struct GameLink: View {
  let game: ClubRugby.PlayerGame
  let crest: URL?

  var body: some View {
    if game.score != nil {
      NavigationLink(value: Route.match(competition: game.fixture.compId, fixture: game.fixture.id)) {
        GameRow(game: game, crest: crest)
      }
    } else {
      GameRow(game: game, crest: crest)
    }
  }
}

/// A game in a player's list: the opponent and result, when and how they took part.
private struct GameRow: View {
  let game: ClubRugby.PlayerGame
  let crest: URL?

  var body: some View {
    Label {
      Text("\(game.isHome ? "vs" : "at") \(game.opponent)")
      detail
    } icon: {
      crestImage(crest)
    }
    .opacity(game.role == .unused ? 0.6 : 1)
  }

  /// When, how they took part and the result: "Nov 7 · Started · 21–46 (L)".
  private var detail: Text {
    let parts = [game.fixture.date?.formatted(.dateTime.month(.abbreviated).day()), game.side == nil ? game.teamName : nil, game.role.title]
      .compactMap { $0 }.joined(separator: " · ")
    guard let score = game.score else { return Text(parts) }
    return Text("\(parts) · \(score.team)–\(score.opponent) \(resultSymbol(team: score.team, opponent: score.opponent))")
  }
}
