import ClubRugbyKit
import SwiftUI

/// One player: their team and totals at the top, then each side they could play for with
/// its verdict, the matches they were named for on that side, by opponent, and the
/// verdict's notes below.
struct PlayerView: View {
  enum RoleFilter: String, CaseIterable, Identifiable {
    case all, played, started, sub

    var id: String { rawValue }

    var label: String {
      switch self {
      case .all: "All"
      case .played: "Played"
      case .started: "Started"
      case .sub: "Subs"
      }
    }

    func matches(_ game: ClubRugby.PlayerGame) -> Bool {
      switch self {
      case .all: true
      case .played: game.role != .unused
      case .started: game.role == .started
      case .sub: game.role == .sub
      }
    }
  }

  let id: String
  @Environment(AppModel.self) private var model
  @State private var roleFilter: RoleFilter = .all

  var body: some View {
    let service = model.service
    Loader(id: id) {
      let games = try await service.playerGames(id: id)
      return (
        try await service.player(id: id), games, await service.playerPoints(id: id, games: games),
        try await service.teamCrests())
    } content: { (profile: ClubRugby.PlayerProfile, games: [ClubRugby.PlayerGame], points: Int, crests: [String: URL]) in
      let visibleGames = games.filter { roleFilter.matches($0) }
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
      .modifier(BottomFilterBar(selection: $roleFilter))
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

/// The match-type filter as the bottom bar: a floating Liquid Glass bar when present.
/// The glass capsule is a static view that observes nothing, and only the buttons in
/// front of it update when the selection changes — putting the filter in a system
/// `.bottomBar` toolbar item instead made the toolbar's glass update repeatedly in
/// the same frame as the list and tab bar ("glassEffect() tried to update multiple
/// times per frame").
private struct BottomFilterBar: ViewModifier {
  @Binding var selection: PlayerView.RoleFilter

  func body(content: Content) -> some View {
    content.safeAreaInset(edge: .bottom, spacing: 0) {
      // Plain buttons in the one glass capsule: a segmented picker's own grey track
      // inside the capsule read as a second pill. The selected filter is semibold.
      HStack(spacing: 0) {
        ForEach(PlayerView.RoleFilter.allCases) { filter in
          Button {
            selection = filter
          } label: {
            Text(filter.label)
              .font(.subheadline.weight(selection == filter ? .semibold : .regular))
              .foregroundStyle(selection == filter ? Color.primary : Color.secondary)
              .frame(maxWidth: .infinity)
              .padding(.vertical, 10)
              .contentShape(Rectangle())
          }
          .buttonStyle(.plain)
          .accessibilityAddTraits(selection == filter ? .isSelected : [])
        }
      }
      .padding(8)
      .background { GlassCapsule() }
      .padding(.horizontal, 16)
      .padding(.top, 8)
      .padding(.bottom, 8)
    }
  }
}

/// The floating bar's glass surface: constant, with no state or bindings, so
/// selection changes and scrolling never ask it to update.
private struct GlassCapsule: View {
  var body: some View {
    Capsule()
      .fill(Color.clear)
      .glassEffect(.regular, in: Capsule())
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
        ForEach(notes, id: \.self) { Text($0) }
      }
    }
  }

  /// The verdict's reasons, doubts, cautions and pending notes, each once: the same
  /// sentence can be both a doubt and pending.
  private var notes: [String] {
    var seen = Set<String>()
    return (verdict.reasons + verdict.doubts + verdict.cautions + verdict.pending).filter { seen.insert($0).inserted }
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
