import ClubRugbyKit
import SwiftUI

/// Every competition, current season first.
struct CompetitionsView: View {
  @Environment(AppModel.self) private var model
  @State private var search = ""

  var body: some View {
    let service = model.service
    Loader(id: "competitions") { try await service.listSeasons() } content: { seasons in
      List {
        ForEach(seasons.competitions) { season in
          let comps = season.competitions.filter {
            search.isEmpty || SearchText.score(name: $0.name, query: search) != nil
          }
          if !comps.isEmpty {
            Section(season.current ? "\(season.season) · Current" : season.season) {
              ForEach(comps) { comp in
                NavigationLink(value: Route.competition(comp.id)) {
                  Label {
                    Text(comp.name)
                    Text("\(comp.teams) teams · \(comp.results) results · \(comp.fixtures) to play")
                  } icon: {
                    Image(systemName: "trophy")
                  }
                }
              }
            }
          }
        }
        Section {} footer: { AsOfFooter() }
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
        case .standings: !(file.ladder?.ladderPools.isEmpty ?? true)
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
        case .standings: if let ladder = file.ladder { Standings(ladder: ladder, crests: crests) }
        case .results: Results(competition: id, fixtures: results, crests: crests)
        case .fixtures: Upcoming(fixtures: upcoming, crests: crests)
        case .leaders: if let leaders = file.leaders { LeadersList(leaders: leaders, crests: crests) }
        case nil:
          ContentUnavailableView("Nothing Yet", systemImage: "calendar", description: Text("No standings, results or fixtures."))
        }
      }
      .navigationTitle(file.name)
      .toolbarTitleDisplayMode(.inline)
      .shareToolbar("competition/\(id)/")
    }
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

private struct Standings: View {
  let ladder: Ladder
  let crests: [String: URL]

  var body: some View {
    ForEach(ladder.ladderPools) { pool in
      Section {
        ForEach(pool.teams.sorted { $0.position < $1.position }) { team in
          LabeledContent {
            Text("\(Int(team.totalMatchPoints)) pts").monospacedDigit()
          } label: {
            Label {
              Text("\(Int(team.position)). \(team.name)")
              Text("Won \(Int(team.matchesWon)), lost \(Int(team.matchesLost)), drawn \(Int(team.matchesDrawn))")
            } icon: {
              crestImage(crests[team.name])
            }
          }
        }
      } header: {
        if ladder.hasPools { Text(pool.poolName) }
      }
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
      Section(round) {
        ForEach(games) { fixture in
          NavigationLink(value: Route.match(competition: competition, fixture: fixture.id)) {
            VStack(alignment: .leading) {
              scoreLine(fixture.homeTeam, against: fixture.awayTeam)
              scoreLine(fixture.awayTeam, against: fixture.homeTeam)
            }
          }
        }
      }
    }
  }

  private func scoreLine(_ team: TeamScore, against other: TeamScore) -> some View {
    let won = (Int(team.score) ?? 0) > (Int(other.score) ?? 0)
    return LabeledContent {
      Text(team.score).monospacedDigit().fontWeight(won ? .bold : .regular)
    } label: {
      Label {
        Text(team.name).fontWeight(won ? .semibold : .regular)
      } icon: {
        crestImage(crests[team.name], size: 22)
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
          LabeledContent {
            if let date = fixture.date { Text(date.formatted(date: .omitted, time: .shortened)) }
          } label: {
            Label {
              Text(fixture.homeTeam.name)
              Text("v \(fixture.awayTeam.name)")
            } icon: {
              crestImage(crests[fixture.homeTeam.name])
            }
          }
        }
      }
    }
  }
}

private struct LeadersList: View {
  let leaders: Leaders
  let crests: [String: URL]

  var body: some View {
    Section {
      ForEach(Array(leaders.players.prefix(25).enumerated()), id: \.element.id) { rank, leader in
        LabeledContent {
          Text("\(leader.points) pts").monospacedDigit()
        } label: {
          Label {
            Text("\(rank + 1). \(leader.name)")
            Text([leader.team, breakdown(leader)].filter { !$0.isEmpty }.joined(separator: " · "))
          } icon: {
            crestImage(crests[leader.team])
          }
        }
      }
    } footer: {
      Text("From the \(leaders.games) match records with scoring events. T tries, C conversions, P penalty goals, DG drop goals.")
    }
  }

  private func breakdown(_ leader: ScoringLeader) -> String {
    [(leader.tries, "T"), (leader.conversions, "C"), (leader.penaltyGoals, "P"), (leader.dropGoals, "DG")]
      .filter { $0.0 > 0 }.map { "\($0.0)\($0.1)" }.joined(separator: " ")
  }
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
