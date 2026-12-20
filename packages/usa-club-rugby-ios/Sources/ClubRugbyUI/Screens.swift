import ClubRugbyKit
import SwiftUI


/// The app's screens: clubs, players and competitions, each in its own tab.
public struct RootView: View {
  @State private var model: AppModel

  public init(model: AppModel) {
    _model = State(initialValue: model)
  }

  public var body: some View {
    TabView {
      Tab("Clubs", systemImage: "shield") { NavigationStack { ClubsView().destinations() } }
      Tab("Players", systemImage: "person.2") { NavigationStack { PlayersView().destinations() } }
      Tab("Competitions", systemImage: "list.number") {
        NavigationStack { CompetitionsView().destinations() }
      }
    }
    .environment(model)
    .task { await model.start() }
  }
}

extension View {
  func destinations() -> some View {
    navigationDestination(for: Route.self) { route in
      switch route {
      case .club(let key): ClubView(key: key)
      case .player(let id): PlayerView(id: id)
      case .competition(let id): CompetitionView(id: id)
      case .match(let competition, let fixture): MatchView(competition: competition, fixture: fixture)
      }
    }
  }
}

// MARK: - Clubs

struct ClubsView: View {
  @Environment(AppModel.self) private var model
  @State private var search = ""

  var body: some View {
    let service = model.service
    Loader(id: "clubs") { try await service.listClubs() } content: { list in
      let clubs = list.clubs.filter { search.isEmpty || SearchText.score(name: $0.name, query: search) != nil }
      List {
        Section {
          ForEach(clubs) { club in
            NavigationLink(value: Route.club(club.key)) {
              VStack(alignment: .leading) {
                Text(club.name)
                Text(club.sides.map(\.label).joined(separator: " · "))
                  .font(.caption).foregroundStyle(.secondary)
              }
            }
          }
        } footer: {
          AsOfFooter()
        }
      }
      .overlay {
        if clubs.isEmpty { ContentUnavailableView.search(text: search) }
      }
    }
    .navigationTitle("Clubs")
    .searchable(text: $search, prompt: "Club name")
    .refreshable { await model.sync() }
  }
}

struct ClubView: View {
  let key: String
  @Environment(AppModel.self) private var model
  @State private var sideLabel: String?
  @State private var status: VerdictStatus?

  var body: some View {
    let service = model.service
    Loader(id: key) {
      (try await service.club(key: key), try await service.clubEligibility(club: key))
    } content: { (club: Club, file: VerdictsFile) in
      let side = file.sides.first { $0.label == sideLabel } ?? file.sides.first
      List {
        if file.sides.count > 1 {
          Picker("Side", selection: Binding(get: { side?.label }, set: { sideLabel = $0 })) {
            ForEach(file.sides, id: \.label) { Text($0.label).tag(Optional($0.label)) }
          }
          .pickerStyle(.segmented)
        }
        if let side {
          Section("Summary") {
            LabeledContent("Eligible", value: "\(side.summary.eligible) of \(side.summary.total)")
            LabeledContent("On Track", value: "\(side.summary.onTrack)")
            LabeledContent("Caution", value: "\(side.summary.caution)")
          }
          Section {
            Picker("Status", selection: $status) {
              Text("All").tag(VerdictStatus?.none)
              ForEach(VerdictStatus.allCases.filter { $0 != .unknown }, id: \.self) {
                Text($0.title).tag(Optional($0))
              }
            }
            let players = side.players.filter { status == nil || $0.status == status }
            ForEach(players) { verdict in
              NavigationLink(value: Route.player(verdict.playerId)) {
                HStack {
                  VStack(alignment: .leading) {
                    Text(verdict.name)
                    Text("\(verdict.participation) matches on \(side.label)")
                      .font(.caption).foregroundStyle(.secondary)
                  }
                  Spacer()
                  StatusBadge(status: verdict.status)
                }
              }
            }
          } header: {
            Text("Players")
          } footer: {
            AsOfFooter()
          }
        }
      }
      .navigationTitle(club.name)
    }
    .refreshable { await model.sync() }
  }
}

// MARK: - Players

struct PlayersView: View {
  @Environment(AppModel.self) private var model
  @State private var search = ""

  var body: some View {
    let service = model.service
    let query = search
    List {
      if query.count >= 2 {
        Loader(id: query) { try await service.searchPlayers(name: query) } content: { players in
          if players.isEmpty {
            ContentUnavailableView.search(text: query)
          }
          ForEach(players) { player in
            NavigationLink(value: Route.player(player.id)) { Text(player.name) }
          }
        }
      } else {
        ContentUnavailableView("Find a Player", systemImage: "magnifyingglass", description: Text("Type at least two letters of a name."))
      }
    }
    .navigationTitle("Players")
    .searchable(text: $search, prompt: "Player name")
  }
}

struct PlayerView: View {
  let id: String
  @Environment(AppModel.self) private var model

  var body: some View {
    let service = model.service
    Loader(id: id) { try await service.player(id: id) } content: { profile in
      List {
        if profile.clubs.isEmpty {
          Text("No verdicts this season.")
        }
        ForEach(profile.clubs) { entry in
          Section {
            ForEach(entry.sides) { side in
              VerdictDetail(side: side.label, verdict: side.verdict)
            }
            NavigationLink(value: Route.club(entry.club.key)) { Text("All \(entry.club.name) players") }
          } header: {
            Text(entry.club.name)
          }
        }
        Section {} footer: { AsOfFooter() }
      }
      .navigationTitle(profile.name)
    }
  }
}

struct VerdictDetail: View {
  let side: String
  let verdict: Verdict

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack {
        Text(side).font(.headline)
        Spacer()
        StatusBadge(status: verdict.status)
      }
      Text("Played \(verdict.played), substitute \(verdict.substitute): \(verdict.participation) matches")
        .font(.subheadline)
      if !verdict.otherSides.isEmpty {
        Text(verdict.otherSides.map { "\($0.label): \($0.participation)" }.joined(separator: " · "))
          .font(.caption).foregroundStyle(.secondary)
      }
      ForEach(verdict.reasons + verdict.cautions + verdict.pending, id: \.self) { line in
        Text("• \(line)").font(.callout)
      }
    }
    .padding(.vertical, 4)
  }
}

// MARK: - Competitions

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
            Section(season.current ? "\(season.season) (current)" : season.season) {
              ForEach(comps) { comp in
                NavigationLink(value: Route.competition(comp.id)) {
                  VStack(alignment: .leading) {
                    Text(comp.name)
                    Text("\(comp.teams) teams · \(comp.results) results · \(comp.fixtures) fixtures")
                      .font(.caption).foregroundStyle(.secondary)
                  }
                }
              }
            }
          }
        }
      }
    }
    .navigationTitle("Competitions")
    .searchable(text: $search, prompt: "Competition name")
  }
}

struct CompetitionView: View {
  let id: String
  @Environment(AppModel.self) private var model

  var body: some View {
    let service = model.service
    Loader(id: id) { try await service.competition(id: id) } content: { file in
      List {
        if let ladder = file.ladder {
          ForEach(ladder.ladderPools) { pool in
            Section(ladder.hasPools ? pool.poolName : "Standings") {
              ForEach(pool.teams.sorted { $0.position < $1.position }) { team in
                HStack {
                  Text("\(Int(team.position))").monospacedDigit().frame(width: 24, alignment: .trailing)
                  Text(team.name)
                  Spacer()
                  Text("\(Int(team.matchesWon))-\(Int(team.matchesLost))-\(Int(team.matchesDrawn))")
                    .monospacedDigit().foregroundStyle(.secondary)
                  Text("\(Int(team.totalMatchPoints))").monospacedDigit().bold().frame(width: 32, alignment: .trailing)
                }
              }
            }
          }
        }
        let results = file.fixtures.filter(\.isPlayed).sorted { $0.dateTime > $1.dateTime }
        let upcoming = file.fixtures.filter { !$0.isPlayed }.sorted { $0.dateTime < $1.dateTime }
        if !upcoming.isEmpty {
          Section("Fixtures") { ForEach(upcoming) { FixtureRow(fixture: $0) } }
        }
        if !results.isEmpty {
          Section("Results") {
            ForEach(results) { fixture in
              NavigationLink(value: Route.match(competition: id, fixture: fixture.id)) {
                FixtureRow(fixture: fixture)
              }
            }
          }
        }
        if let leaders = file.leaders, !leaders.players.isEmpty {
          Section("Scoring Leaders") {
            ForEach(leaders.players.prefix(10)) { leader in
              HStack {
                VStack(alignment: .leading) {
                  Text(leader.name)
                  Text(leader.team).font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Text("\(leader.points) pts · \(leader.tries) T").monospacedDigit()
              }
            }
          }
        }
      }
      .navigationTitle(file.name)
    }
  }
}

struct FixtureRow: View {
  let fixture: Fixture

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack {
        Text(fixture.homeTeam.name)
        Spacer()
        Text(fixture.homeTeam.score).monospacedDigit().bold()
      }
      HStack {
        Text(fixture.awayTeam.name)
        Spacer()
        Text(fixture.awayTeam.score).monospacedDigit().bold()
      }
      Text([fixture.round, fixture.date?.formatted(date: .abbreviated, time: .shortened)].compactMap { $0 }.joined(separator: " · "))
        .font(.caption).foregroundStyle(.secondary)
    }
  }
}

struct MatchView: View {
  let competition: String
  let fixture: String
  @Environment(AppModel.self) private var model

  var body: some View {
    let service = model.service
    Loader(id: "\(competition)/\(fixture)") {
      try await service.match(competition: competition, fixture: fixture)
    } content: { match in
      List {
        if !match.venue.isEmpty { Section { LabeledContent("Venue", value: match.venue) } }
        Section("Events") {
          if match.events.isEmpty { Text("No events recorded.") }
          ForEach(Array(match.events.enumerated()), id: \.offset) { _, event in
            HStack(alignment: .firstTextBaseline) {
              Text(event.minute.map { "\($0)'" } ?? "").monospacedDigit().frame(width: 36, alignment: .leading)
              VStack(alignment: .leading) {
                Text(event.type)
                if let player = event.player { Text(player).font(.caption) }
                if let on = event.on, let off = event.off { Text("\(on) on, \(off) off").font(.caption) }
              }
              Spacer()
              Text(event.side?.capitalized ?? "").font(.caption).foregroundStyle(.secondary)
            }
          }
        }
        SheetSection(title: "Home", sheet: match.sheets.home)
        SheetSection(title: "Away", sheet: match.sheets.away)
      }
      .navigationTitle("Match")
    }
  }
}

struct SheetSection: View {
  let title: String
  let sheet: MatchSheet

  var body: some View {
    Section(title) {
      ForEach(Array((sheet.starters + sheet.substitutes).enumerated()), id: \.offset) { _, player in
        HStack {
          Text(player.shirtNumber).monospacedDigit().frame(width: 28, alignment: .trailing)
          if player.withheld || player.id.isEmpty {
            Text(player.name)
          } else {
            NavigationLink(value: Route.player(player.id)) { Text(player.name) }
          }
        }
      }
    }
  }
}
