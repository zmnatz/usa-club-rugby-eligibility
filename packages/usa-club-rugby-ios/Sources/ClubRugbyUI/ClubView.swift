import Charts
import ClubRugbyKit
import SwiftUI

/// One club: its teams and their results, grouped by competition, and — under the
/// Roster tab — each side's verdicts: how many are eligible, then its players by last
/// name, filtered by category as on the site.
struct ClubView: View {
  let key: String
  @Environment(AppModel.self) private var model
  /// The tabs, in order: Results, then a roster for each division.
  private enum Page: Hashable {
    case results
    case roster(String)
  }

  /// The selected tab.
  @State private var page = Page.results
  @State private var search = ""
  /// The status the roster is filtered to, set from the menu or by tapping the chart.
  @State private var focus: VerdictStatus?
  @State private var chartAngle: Int?

  var body: some View {
    let service = model.service
    Loader(id: key) {
      (
        try await service.club(key: key), try await service.clubEligibility(club: key),
        try await service.clubFixtures(key: key), try await service.teamCrests())
    } content: { (club: Club, file: VerdictsFile, fixtures: [Fixture], crests: [String: URL]) in
      TabView(selection: $page) {
        Tab("Results", systemImage: "list.bullet", value: Page.results) {
          List { resultsSections(club: club, fixtures: fixtures, crests: crests) }
            .alphabeticIndex()
        }
        ForEach(file.sides, id: \.label) { side in
          Tab(file.sides.count > 1 ? side.label : "Roster", systemImage: "person.2", value: Page.roster(side.label)) {
            List { rosterSections(side: side, season: file.season) }
              .alphabeticIndex()
          }
        }
      }
      .navigationTitle(club.name)
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        if page != .results {
          ToolbarItem(placement: .primaryAction) {
            Menu {
              Picker("Show", selection: $focus) {
                Text("All").tag(VerdictStatus?.none)
                ForEach(VerdictStatus.allCases.filter { $0 != .unknown }.reversed(), id: \.self) {
                  Text($0.title).tag(Optional($0))
                }
              }
            } label: {
              Label("Filter", systemImage: focus == nil
                ? "line.3.horizontal.decrease" : "line.3.horizontal.decrease.circle.fill")
            }
          }
        }
        ToolbarItem(placement: .principal) {
          Label {
            Text(club.name).font(.headline)
          } icon: {
            crestImage(Crest.url(club.crest), size: 28)
          }
          .labelStyle(.titleAndIcon)
        }
      }
      .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: page == .results ? "Teams and competitions" : "Players")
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
      }.filter {
        search.isEmpty || $0.homeTeam.name.localizedStandardContains(search)
          || $0.awayTeam.name.localizedStandardContains(search)
          || $0.compName.localizedStandardContains(search)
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

  private func toggle(_ status: VerdictStatus) {
    withAnimation { focus = focus == status ? nil : status }
  }

  /// A Roster tab: one side's players by last name, filtered by category and the search box.
  @ViewBuilder
  private func rosterSections(side: VerdictSide, season: String) -> some View {
    let counts = Dictionary(grouping: side.players, by: \.status).mapValues(\.count)
    let statuses = VerdictStatus.allCases.filter { (counts[$0] ?? 0) > 0 }
    if !statuses.isEmpty {
      Section {
        HStack(spacing: 20) {
          Chart(statuses, id: \.self) { status in
            SectorMark(angle: .value("Players", counts[status] ?? 0), innerRadius: .ratio(0.62), angularInset: 1.5)
              .cornerRadius(4)
              .foregroundStyle(status.color)
              .opacity(focus == nil || focus == status ? 1 : 0.3)
          }
          .chartAngleSelection(value: $chartAngle)
          .onChange(of: chartAngle) { _, angle in
            guard let angle else { return }
            var running = 0
            for status in statuses {
              running += counts[status] ?? 0
              if angle <= running {
                toggle(status)
                break
              }
            }
            chartAngle = nil
          }
          .chartBackground { _ in
            VStack(spacing: 0) {
              Text("\(side.summary.eligible)").font(.title2.bold()).monospacedDigit()
              Text("eligible").font(.caption2).foregroundStyle(.secondary)
            }
          }
          .frame(width: 130, height: 130)
          VStack(alignment: .leading, spacing: 6) {
            ForEach(statuses, id: \.self) { status in
              Button { toggle(status) } label: {
                Label {
                  Text("\(counts[status] ?? 0) ") + Text(status.title).foregroundStyle(.secondary)
                } icon: {
                  Image(systemName: focus == status ? "checkmark.circle.fill" : "circle.fill")
                    .foregroundStyle(status.color).imageScale(.small)
                }
                .font(.subheadline)
              }
              .buttonStyle(.plain)
              .opacity(focus == nil || focus == status ? 1 : 0.5)
            }
          }
          Spacer(minLength: 0)
        }
        .padding(.vertical, 4)
      }
    }
    let players = side.players
      .filter { focus == nil || $0.status == focus }
      .filter { search.isEmpty || SearchText.score(name: $0.name, query: search) != nil }
      .sorted { lastNameOrder($0.name) < lastNameOrder($1.name) }
    ForEach(lettered(players, by: { lastNameOrder($0.name) }), id: \.letter) { run in
      Section {
        ForEach(run.items) { verdict in
          NavigationLink(value: Route.player(verdict.playerId)) {
            Label {
              Text(verdict.name)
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

}
