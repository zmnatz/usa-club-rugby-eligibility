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
      let comps = (selected?.competitions ?? [])
        .filter { search.isEmpty || SearchText.score(name: $0.name, query: search) != nil }
        .sorted {
          competitionSortKey($0.name).localizedStandardCompare(competitionSortKey($1.name)) == .orderedAscending
        }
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

/// A competition's name without any leading year or season, e.g. "2027 Midwest Men's D1"
/// as "Midwest Men's D1", matching how the published list is sorted.
private func competitionSortKey(_ name: String) -> String {
  let stripped = name.replacingOccurrences(
    of: #"^\s*(?:19|20)\d{2}(?:\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2}))?\s*[-–:]?\s*"#,
    with: "",
    options: .regularExpression
  )
  return stripped.isEmpty ? name : stripped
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

extension CompetitionFile {
  /// Each team's crest: its own from the ladder, else its club's.
  func crests(fallback: [String: URL]) -> [String: URL] {
    var crests = fallback
    for pool in ladder?.ladderPools ?? [] {
      for team in pool.teams {
        if let url = Crest.url(team.crest) { crests[team.name] = url }
      }
    }
    return crests
  }
}

private extension Ladder {
  var nonEmptyPools: [LadderPool] {
    ladderPools.filter { !$0.teams.isEmpty }
  }
}

private struct TableColumn<Row>: Identifiable {
  let label: String
  let title: String
  var isTotal = false
  let value: (Row) -> String

  var id: String { label }
}

private struct PinnedTable<Row, Leading: View>: View {
  let title: String
  let rows: [Row]
  let columns: [TableColumn<Row>]
  let rowHeight: CGFloat
  let leadingWidth: CGFloat
  @ViewBuilder let leadingCell: (Row) -> Leading

  @Environment(\.horizontalSizeClass) private var sizeClass
  @ScaledMetric(relativeTo: .caption) private var headerHeight: CGFloat = 30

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

  private var leadingColumn: some View {
    Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        Text(title)
          .font(.caption.weight(.semibold))
          .foregroundStyle(.secondary)
          .padding(.horizontal, 10)
          .frame(height: headerHeight, alignment: .leading)
      }
      Divider()
      ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
        GridRow {
          leadingCell(row)
            .padding(.horizontal, 10)
            .frame(height: rowHeight, alignment: .leading)
        }
        if index < rows.count - 1 { Divider() }
      }
    }
  }

  private var statsColumns: some View {
    Grid(alignment: .trailing, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(columns) { column in
          Text(column.label)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .padding(.horizontal, 6)
            .frame(minWidth: 28, alignment: .trailing)
            .frame(height: headerHeight)
            .accessibilityLabel(column.title)
        }
      }
      Divider()
      ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
        GridRow {
          ForEach(columns) { column in
            Text(column.value(row))
              .font(column.isTotal ? .footnote.weight(.semibold) : .footnote)
              .monospacedDigit()
              .padding(.horizontal, 6)
              .frame(minWidth: 28, alignment: .trailing)
              .frame(height: rowHeight)
          }
        }
        if index < rows.count - 1 { Divider() }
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

  private static let columns: [TableColumn<LadderTeam>] = [
    TableColumn(label: "W", title: "Won") { number($0.matchesWon) },
    TableColumn(label: "D", title: "Drawn") { number($0.matchesDrawn) },
    TableColumn(label: "L", title: "Lost") { number($0.matchesLost) },
    TableColumn(label: "P", title: "Competition points", isTotal: true) { number($0.totalMatchPoints) },
    TableColumn(label: "PD", title: "Points difference") { number($0.pointsDifference) },
  ]

  var body: some View {
    let pools = ladder.nonEmptyPools
    ForEach(Array(pools.enumerated()), id: \.element.id) { index, pool in
      Section {
        PinnedTable(
          title: "Team",
          rows: pool.teams.sorted { $0.position < $1.position },
          columns: Self.columns,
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
      Text(Self.number(team.position))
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

  private func poolTitle(_ pool: LadderPool, totalPools: Int) -> String? {
    guard totalPools > 1 || pool.poolName != "pool-default" else { return nil }
    return pool.poolName == "pool-default" ? "Table" : pool.poolName
  }

  private static func number(_ value: Double) -> String {
    value.rounded() == value ? "\(Int(value))" : value.formatted()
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

  private static let columns: [TableColumn<Row>] = [
    TableColumn(label: "Pts", title: "Points", isTotal: true) { "\($0.leader.points)" },
    TableColumn(label: "T", title: "Tries") { "\($0.leader.tries)" },
    TableColumn(label: "C", title: "Conversions") { "\($0.leader.conversions)" },
    TableColumn(label: "P", title: "Penalty goals") { "\($0.leader.penaltyGoals)" },
    TableColumn(label: "DG", title: "Drop goals") { "\($0.leader.dropGoals)" },
  ]

  var body: some View {
    let rows = leaders.players.prefix(25).enumerated().map { Row(rank: $0.offset + 1, leader: $0.element) }
    Section {
      PinnedTable(
        title: "Player",
        rows: rows,
        columns: Self.columns,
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

/// A round's title with its date: "Round 7 · Oct 3", or the span when its games
/// were played over several days ("Round 1 · Oct 3–4", "Round 1 · Sep 26 – Oct 24").
func roundTitle(_ round: String, games: [Fixture]) -> String {
  let days = Set(games.compactMap { $0.date.map { Calendar.current.startOfDay(for: $0) } }).sorted()
  guard let first = days.first, let last = days.last else { return round }
  let day = { (date: Date) in date.formatted(.dateTime.month(.abbreviated).day()) }
  if first == last {
    return "\(round) · \(day(first))"
  }
  if Calendar.current.isDate(first, equalTo: last, toGranularity: .month) {
    return "\(round) · \(day(first))–\(Calendar.current.component(.day, from: last))"
  }
  return "\(round) · \(day(first)) – \(day(last))"
}

/// Fixtures grouped by round, in the order they come.
func rounds(_ fixtures: [Fixture]) -> [(String, [Fixture])] {
  var order: [String] = []
  var groups: [String: [Fixture]] = [:]
  for fixture in fixtures {
    let round = fixture.round ?? "Other"
    if groups[round] == nil { order.append(round) }
    groups[round, default: []].append(fixture)
  }
  return order.map { ($0, groups[$0] ?? []) }
}
