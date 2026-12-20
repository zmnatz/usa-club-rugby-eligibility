import ClubRugbyKit
import SwiftUI

/// Clubs and players in one list. With nothing typed it lists every club; as you type it
/// narrows the clubs and, from two letters, adds the players whose names match.
struct SearchView: View {
  @Environment(AppModel.self) private var model

  var body: some View {
    @Bindable var model = model
    let service = model.service
    let query = model.search.trimmingCharacters(in: .whitespaces)
    Loader(id: "clubs") { try await service.listClubs() } content: { list in
      let clubs = list.clubs
        .filter { query.isEmpty || SearchText.score(name: $0.name, query: query) != nil }
        .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
      let runs = lettered(clubs, by: \.name)
      let clubNames = Dictionary(list.clubs.map { ($0.key, $0.name) }, uniquingKeysWith: { first, _ in first })
      List {
        if query.count >= 2 {
          Loader(id: query) { try await service.searchPlayers(name: query) } content: { players in
            if !players.isEmpty {
              Section("Players") {
                ForEach(players) { player in
                  NavigationLink(value: Route.player(player.id)) {
                    Label {
                      Text(player.name)
                      Text(player.clubs.map { clubNames[$0] ?? $0 }.joined(separator: ", "))
                    } icon: {
                      Image(systemName: "person.crop.circle")
                    }
                  }
                }
              }
            } else if clubs.isEmpty {
              ContentUnavailableView.search(text: query)
            }
          }
        } else if clubs.isEmpty {
          ContentUnavailableView.search(text: query)
        }
        ForEach(runs, id: \.letter) { run in
          Section {
            ForEach(run.items) { club in
              NavigationLink(value: Route.club(club.key)) {
                LabeledContent {
                  Text(club.sides.map(\.label).joined(separator: " · "))
                } label: {
                  Label {
                    Text(club.name)
                  } icon: {
                    crestImage(Crest.url(club.crest))
                  }
                }
              }
            }
          } header: {
            if run.letter == runs.first?.letter { Text(query.isEmpty ? "\(list.season) Clubs" : "Clubs") }
          }
          .sectionIndexLabel(run.letter)
        }
        if !clubs.isEmpty {
          Section {} footer: { AsOfFooter() }
        }
      }
      .alphabeticIndex()
    }
    .navigationTitle("Club Rugby")
    .searchable(text: $model.search, prompt: "Clubs and players")
    .refreshable { await model.sync() }
  }
}
