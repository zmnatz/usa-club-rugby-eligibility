import ClubRugbyKit
import SwiftUI

/// Every competition for one season at a time, with a season menu and A–Z index.
struct CompetitionsView: View {
  @Environment(AppModel.self) private var model
  @State private var search = ""
  @State private var seasonSlug: String?

  var body: some View {
    let service = model.service
    Loader(id: "competitions") { try await service.listSeasons() } content: { seasons in
      let selected = seasons.competitions.first { $0.slug == seasonSlug }
        ?? seasons.competitions.first { $0.current }
        ?? seasons.competitions.first
      let comps = searchedCompetitions(selected?.competitions ?? [], query: search)
      let runs = lettered(comps, by: { competitionSortKey($0.name) })
      List {
        ForEach(runs, id: \.letter) { run in
          Section {
            ForEach(run.items) { comp in
              NavigationLink(value: Route.competition(comp.id)) {
                Label(comp.name, systemImage: "trophy")
              }
            }
          } header: {
            if run.letter == runs.first?.letter, let selected {
              Text(selected.current ? "\(selected.season) · Current" : selected.season)
            }
          }
          .sectionIndexLabel(run.letter)
        }
        if comps.isEmpty, !search.isEmpty {
          ContentUnavailableView.search(text: search)
        }
        if !comps.isEmpty {
          Section {} footer: { AsOfFooter() }
        }
      }
      .alphabeticIndex()
      .toolbar {
        if seasons.competitions.count > 1, let selected {
          ToolbarItem(placement: .primaryAction) {
            Menu {
              Picker("Season", selection: $seasonSlug) {
                ForEach(seasons.competitions) { season in
                  Text(season.current ? "\(season.season) · Current" : season.season)
                    .tag(Optional(season.slug))
                }
              }
            } label: {
              Label(selected.season, systemImage: "calendar")
                .labelStyle(.titleAndIcon)
            }
          }
        }
      }
    }
    .navigationTitle("Competitions")
    .searchable(text: $search, prompt: "Competition name")
    .refreshable { await model.sync() }
  }
}

/// One competition: its standings, results, fixtures or scoring leaders, one at a time.
struct CompetitionView: View {
  enum Part: String, CaseIterable, Identifiable {
    case standings = "Standings", results = "Results", fixtures = "Fixtures", leaders = "Leaders"
    var id: Self { self }
  }

  let id: String
  @Environment(AppModel.self) private var model
  @State private var part: Part?
  @State private var selectedClub: String?
  @State private var selectedPlayer: String?

  var body: some View {
    let service = model.service
    Loader(id: id) {
      (try await service.competition(id: id), try await service.teamCrests())
    } content: { (file: CompetitionFile, clubCrests: [String: URL]) in
      let crests = file.crests(fallback: clubCrests)
      let results = file.fixtures.filter(\.isPlayed).sorted { $0.dateTime > $1.dateTime }
      let upcoming = file.fixtures.filter { !$0.isPlayed }.sorted { $0.dateTime < $1.dateTime }
      let parts = Part.allCases.filter {
        switch $0 {
        case .standings: !(file.ladder?.nonEmptyPools.isEmpty ?? true)
        case .results: !results.isEmpty
        case .fixtures: !upcoming.isEmpty
        case .leaders: !(file.leaders?.players.isEmpty ?? true)
        }
      }
      let shown = part.flatMap { parts.contains($0) ? $0 : nil } ?? parts.first
      List {
        if parts.count > 1 {
          Section {
            Picker("Show", selection: Binding(get: { shown }, set: { part = $0 })) {
              ForEach(parts) { Text($0.rawValue).tag(Optional($0)) }
            }
            .pickerStyle(.segmented)
          } footer: {
            Text(file.season)
          }
        }
        switch shown {
        case .standings:
          if let ladder = file.ladder {
            Standings(ladder: ladder, clubs: (file.current ?? false) ? (file.clubs ?? [:]) : [:], crests: crests) {
              selectedClub = $0
            }
          }
        case .results: Results(competition: id, fixtures: results, crests: crests)
        case .fixtures: Upcoming(fixtures: upcoming, crests: crests)
        case .leaders:
          if let leaders = file.leaders {
            LeadersList(leaders: leaders, linkPlayers: file.current ?? false, crests: crests) {
              selectedPlayer = $0
            }
          }
        case nil:
          ContentUnavailableView("Nothing Yet", systemImage: "calendar", description: Text("No standings, results or fixtures."))
        }
      }
      .navigationTitle(file.name)
      .toolbarTitleDisplayMode(.inline)
      .navigationDestination(item: $selectedClub) { ClubView(key: $0) }
      .navigationDestination(item: $selectedPlayer) { PlayerView(id: $0) }
      .shareToolbar("competition/\(id)/")
    }
    .hidesTabBar()
    .refreshable { await model.sync() }
  }
}

private struct PinnedTable<Row, Leading: View>: View {
  let title: String
  let rows: [Row]
  let columns: [ColumnSpec<Row>]
  let rowHeight: CGFloat
  let leadingWidth: CGFloat
  @ViewBuilder let leadingCell: (Row) -> Leading

  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.displayScale) private var displayScale
  @ScaledMetric(relativeTo: .caption) private var scaledHeaderHeight: CGFloat = 30

  /// Heights in whole pixels, and row lines a full point thick: the system's hairline
  /// `Divider` failed to draw at some rows on one side of the table only.
  private func snapped(_ value: CGFloat) -> CGFloat { (value * displayScale).rounded() / displayScale }
  private var headerHeight: CGFloat { snapped(scaledHeaderHeight) }
  private var cellHeight: CGFloat { snapped(rowHeight) }
  private var line: some View {
    Rectangle().fill(.separator).frame(height: 1)
  }

  var body: some View {
    HStack(spacing: 0) {
      leadingColumn
        .frame(maxWidth: sizeClass == .compact ? leadingWidth : nil, alignment: .leading)
      Divider()
      ScrollView(.horizontal) {
        statsColumns
      }
    }
  }

  // Both halves are stacks of fixed-height cells with a divider between each, so row n
  // is at the same height on the left and the right however its content wraps.
  private var leadingColumn: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(title)
        .font(.caption.weight(.semibold))
        .foregroundStyle(.secondary)
        .padding(.horizontal, 10)
        .frame(height: headerHeight, alignment: .leading)
      ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
        line
        leadingCell(row)
          .padding(.horizontal, 10)
          .frame(maxWidth: .infinity, minHeight: cellHeight, maxHeight: cellHeight, alignment: .leading)
      }
    }
  }

  private var statsColumns: some View {
    HStack(alignment: .top, spacing: 0) {
      ForEach(columns) { column in
        VStack(alignment: .trailing, spacing: 0) {
          Text(column.label)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .padding(.horizontal, 6)
            .frame(minWidth: 28, alignment: .trailing)
            .frame(height: headerHeight)
            .accessibilityLabel(column.title)
          ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
            line
            Text(column.value(row))
              .font(column.isTotal ? .footnote.weight(.semibold) : .footnote)
              .monospacedDigit()
              .padding(.horizontal, 6)
              .frame(minWidth: 28, alignment: .trailing)
              .frame(height: cellHeight)
          }
        }
      }
    }
    .padding(.horizontal, 4)
  }
}

private struct Standings: View {
  let ladder: Ladder
  let clubs: [String: String]
  let crests: [String: URL]
  let onSelectClub: (String) -> Void

  @ScaledMetric(relativeTo: .footnote) private var rowHeight: CGFloat = 46

  var body: some View {
    let pools = ladder.nonEmptyPools
    ForEach(Array(pools.enumerated()), id: \.element.id) { index, pool in
      Section {
        PinnedTable(
          title: "Team",
          rows: pool.teams.sorted { $0.position < $1.position },
          columns: standingsColumns,
          rowHeight: rowHeight,
          leadingWidth: 178
        ) { team in
          teamCell(team)
        }
        .listRowInsets(EdgeInsets())
      } header: {
        if let title = poolTitle(pool, totalPools: pools.count) {
          Text(title)
        }
      } footer: {
        if index == pools.count - 1 {
          Text("W won, D drawn, L lost, P competition points, PD points difference.")
        }
      }
    }
  }

  @ViewBuilder
  private func teamCell(_ team: LadderTeam) -> some View {
    let content = HStack(spacing: 6) {
      Text(formatNumber(team.position))
        .font(.caption.monospacedDigit())
        .foregroundStyle(.secondary)
        .frame(minWidth: 14, alignment: .trailing)
      crestImage(crests[team.name], size: 20)
      Text(shortName(team.name))
        .font(.footnote)
        .lineLimit(2)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
    }
    if let clubKey = clubs[team.name] {
      Button {
        onSelectClub(clubKey)
      } label: {
        content
          .foregroundStyle(.primary)
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    } else {
      content
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// Played fixtures, newest round first, each one leading to its match.
private struct Results: View {
  let competition: String
  let fixtures: [Fixture]
  let crests: [String: URL]

  var body: some View {
    ForEach(rounds(fixtures), id: \.0) { round, games in
      Section(roundTitle(round, games: games)) {
        ForEach(games) { fixture in
          NavigationLink(value: Route.match(competition: competition, fixture: fixture.id)) {
            VStack(alignment: .leading) {
              scoreLine(fixture.homeTeam, against: fixture.awayTeam, crests: crests)
              scoreLine(fixture.awayTeam, against: fixture.homeTeam, crests: crests)
            }
          }
        }
      }
    }
  }

}

/// Fixtures to come, soonest first, by day.
private struct Upcoming: View {
  let fixtures: [Fixture]
  let crests: [String: URL]

  var body: some View {
    let days = Dictionary(grouping: fixtures) { $0.date.map { Calendar.current.startOfDay(for: $0) } ?? .distantFuture }
    ForEach(days.keys.sorted(), id: \.self) { day in
      Section(day == .distantFuture ? "Date to be set" : day.formatted(date: .complete, time: .omitted)) {
        ForEach(days[day] ?? []) { fixture in
          Label {
            Text(shortName(fixture.homeTeam.name))
            Text("v \(shortName(fixture.awayTeam.name))")
          } icon: {
            crestImage(crests[fixture.homeTeam.name])
          }
        }
      }
    }
  }
}

private struct LeadersList: View {
  private struct Row {
    let rank: Int
    let leader: ScoringLeader
  }

  let leaders: Leaders
  let linkPlayers: Bool
  let crests: [String: URL]
  let onSelectPlayer: (String) -> Void

  @ScaledMetric(relativeTo: .footnote) private var rowHeight: CGFloat = 38

  var body: some View {
    let rows = leaders.players.prefix(25).enumerated().map { Row(rank: $0.offset + 1, leader: $0.element) }
    Section {
      PinnedTable(
        title: "Player",
        rows: rows,
        columns: leaderColumns.map { column in ColumnSpec(label: column.label, title: column.title, isTotal: column.isTotal) { column.value($0.leader) } },
        rowHeight: rowHeight,
        leadingWidth: 176
      ) { row in
        playerCell(row)
      }
      .listRowInsets(EdgeInsets())
    } footer: {
      Text("From the \(leaders.games) match records with scoring events. Pts points, T tries, C conversions, P penalty goals, DG drop goals.")
    }
  }

  @ViewBuilder
  private func playerCell(_ row: Row) -> some View {
    let content = HStack(spacing: 6) {
      Text("\(row.rank)")
        .font(.caption.monospacedDigit())
        .foregroundStyle(.secondary)
        .frame(minWidth: 16, alignment: .trailing)
      crestImage(crests[row.leader.team], size: 20)
      Text(row.leader.name)
        .font(.footnote)
        .lineLimit(1)
    }
    if linkPlayers, !row.leader.playerId.isEmpty {
      Button {
        onSelectPlayer(row.leader.playerId)
      } label: {
        content
          .foregroundStyle(.primary)
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
    } else {
      content
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
