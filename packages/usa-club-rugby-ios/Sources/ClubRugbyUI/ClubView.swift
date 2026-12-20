import ClubRugbyKit
import SwiftUI

/// One club: its teams and their results, grouped by competition, and — under the
/// Roster tab — each side's verdicts: how many are eligible, then its players by last
/// name, filtered by category as on the site.
struct ClubView: View {
  enum Part: String, CaseIterable, Identifiable {
    case results = "Results", roster = "Roster"
    var id: Self { self }
  }
  /// The site's status filter (`StatusFilter` in the data package).
  enum Category: String, CaseIterable, Identifiable {
    case all = "All", eligible = "Eligible", warning = "Warning", ineligible = "Ineligible"
    var id: Self { self }

    func includes(_ status: VerdictStatus) -> Bool {
      switch self {
      case .all: true
      case .eligible: status == .eligible
      case .warning: status == .onTrack || status == .caution
      case .ineligible: status == .ineligible || status == .doubtful
      }
    }
  }

  let key: String
  @Environment(AppModel.self) private var model
  @State private var part: Part = .results
  @State private var sideLabel: String?
  @State private var category = Category.all
  @State private var search = ""

  var body: some View {
    let service = model.service
    Loader(id: key) {
      (
        try await service.club(key: key), try await service.clubEligibility(club: key),
        try await service.clubFixtures(key: key), try await service.teamCrests())
    } content: { (club: Club, file: VerdictsFile, fixtures: [Fixture], crests: [String: URL]) in
      let side = file.sides.first { $0.label == sideLabel } ?? file.sides.first
      List {
        Section {
          Picker("Show", selection: $part) {
            ForEach(Part.allCases) { Text($0.rawValue).tag($0) }
          }
          .pickerStyle(.segmented)
        }
        if part == .results {
          resultsSections(club: club, fixtures: fixtures, crests: crests)
        } else if file.sides.count > 1 {
          Picker("Side", selection: Binding(get: { side?.label }, set: { sideLabel = $0 })) {
            ForEach(file.sides, id: \.label) { Text($0.label).tag(Optional($0.label)) }
          }
          .pickerStyle(.segmented)
          .listRowSeparator(.hidden)
        }
        if part == .roster, let side {
          rosterSections(side: side, season: file.season)
        }
      }
      .alphabeticIndex()
      .navigationTitle(club.name)
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .principal) {
          Label {
            Text(club.name).font(.headline)
          } icon: {
            crestImage(Crest.url(club.crest), size: 28)
          }
          .labelStyle(.titleAndIcon)
        }
      }
      .modifier(ClubPlayerSearch(text: $search, enabled: part == .roster))
      .shareToolbar("club/\(key)/")
    }
    .hidesTabBar()
    .refreshable { await model.sync() }
  }

  /// The Results tab: one section per team, its fixtures grouped by competition —
  /// a link to the competition, its results (each leading to its match), then what's
  /// to come.
  @ViewBuilder
  private func resultsSections(club: Club, fixtures: [Fixture], crests: [String: URL]) -> some View {
    ForEach(club.sides, id: \.teamName) { clubSide in
      let teamFixtures = fixtures.filter {
        $0.homeTeam.name == clubSide.teamName || $0.awayTeam.name == clubSide.teamName
      }
      let groups = competitionGroups(teamFixtures)
      Section {
        if groups.isEmpty {
          Text("No fixtures this season.").foregroundStyle(.secondary)
        }
        ForEach(groups) { group in
          NavigationLink(value: Route.competition(group.id)) {
            Label(group.name, systemImage: "trophy").font(.footnote)
          }
          ForEach(group.played) { fixture in
            NavigationLink(value: Route.match(competition: fixture.compId, fixture: fixture.id)) {
              VStack(alignment: .leading, spacing: 2) {
                scoreLine(fixture.homeTeam, against: fixture.awayTeam, crests: crests)
                scoreLine(fixture.awayTeam, against: fixture.homeTeam, crests: crests)
                if let date = fixture.date {
                  Text(date.formatted(.dateTime.month(.abbreviated).day()))
                    .font(.caption).foregroundStyle(.secondary)
                    .padding(.leading, 34)
                }
              }
            }
          }
          ForEach(group.upcoming) { fixture in
            Label {
              Text(shortName(fixture.homeTeam.name))
              Text("v \(shortName(fixture.awayTeam.name))")
              if let date = fixture.date {
                Text(date.formatted(.dateTime.month(.abbreviated).day()))
              }
            } icon: {
              crestImage(crests[fixture.homeTeam.name])
            }
          }
        }
      } header: {
        Text("\(shortName(clubSide.teamName)) \(clubSide.label)")
      }
    }
    Section {} footer: { AsOfFooter() }
  }

  /// The Roster tab: one side's eligible count, then its players by last name,
  /// filtered by category and the search box.
  @ViewBuilder
  private func rosterSections(side: VerdictSide, season: String) -> some View {
    let counts = Dictionary(grouping: side.players, by: \.status).mapValues(\.count)
    Section {
      Gauge(value: Double(side.summary.eligible), in: 0...Double(max(side.summary.total, 1))) {
        Text("Eligible")
      } currentValueLabel: {
        Text("\(side.summary.eligible) of \(side.summary.total)")
      }
      .tint(.green)
      ForEach(VerdictStatus.allCases.filter { (counts[$0] ?? 0) > 0 }, id: \.self) { status in
        LabeledContent {
          Text("\(counts[status] ?? 0)").monospacedDigit()
        } label: {
          status.label
        }
      }
    }
    let players = side.players
      .filter { category.includes($0.status) }
      .filter { search.isEmpty || SearchText.score(name: $0.name, query: search) != nil }
      .sorted { lastNameOrder($0.name) < lastNameOrder($1.name) }
    Section {
      Picker("Show", selection: $category) {
        ForEach(Category.allCases) { Text($0.rawValue).tag($0) }
      }
      .pickerStyle(.segmented)
    }
    ForEach(lettered(players, by: { lastNameOrder($0.name) }), id: \.letter) { run in
      Section {
        ForEach(run.items) { verdict in
          NavigationLink(value: Route.player(verdict.playerId)) {
            Label {
              Text(verdict.name)
              Text(detail(verdict, side: side.label))
            } icon: {
              Image(systemName: verdict.status.symbol).foregroundStyle(verdict.status.color)
                .accessibilityLabel(verdict.status.title)
            }
          }
        }
      }
      .sectionIndexLabel(run.letter)
    }
    if players.isEmpty, !search.isEmpty {
      ContentUnavailableView.search(text: search)
    }
    Section {} footer: {
      VStack(alignment: .leading, spacing: 4) {
        Text("\(side.teamName) · \(season)")
        AsOfFooter()
      }
    }
  }

  /// One team's fixtures in one competition: played newest first, then to come.
  private struct CompetitionGroup: Identifiable {
    let id: String
    let name: String
    let played: [Fixture]
    let upcoming: [Fixture]
  }

  private func competitionGroups(_ fixtures: [Fixture]) -> [CompetitionGroup] {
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

  /// A player's matches by side and the main reason for their status.
  private func detail(_ verdict: Verdict, side: String) -> String {
    let matches = verdict.matchesBySide(side)
    guard let reason = (verdict.reasons + verdict.doubts + verdict.cautions + verdict.pending).first else {
      return matches
    }
    return "\(matches) · \(reason)"
  }

}

/// The player search box, only on the Roster tab it filters.
private struct ClubPlayerSearch: ViewModifier {
  @Binding var text: String
  let enabled: Bool

  func body(content: Content) -> some View {
    if enabled {
      content.searchable(text: $text, prompt: "Players")
    } else {
      content
    }
  }
}

/// A name's sort key by last name, then the whole name: "Aguilar Alan" for "Alan Aguilar".
func lastNameOrder(_ name: String) -> String {
  let words = name.split(separator: " ")
  guard let last = words.last else { return name }
  return ([last] + words.dropLast()).joined(separator: " ").lowercased()
}
