import ClubRugbyKit
import SwiftUI

/// One club's verdicts for one side at a time: how many are eligible, then its players
/// by last name, filtered by category as on the site.
struct ClubView: View {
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
  @State private var sideLabel: String?
  @State private var category = Category.all
  @State private var search = ""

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
          .listRowSeparator(.hidden)
        }
        if let side {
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
              Text("\(side.teamName) · \(file.season)")
              AsOfFooter()
            }
          }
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
      .searchable(text: $search, prompt: "Players")
      .shareToolbar("club/\(key)/")
    }
    .refreshable { await model.sync() }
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

/// A name's sort key by last name, then the whole name: "Aguilar Alan" for "Alan Aguilar".
func lastNameOrder(_ name: String) -> String {
  let words = name.split(separator: " ")
  guard let last = words.last else { return name }
  return ([last] + words.dropLast()).joined(separator: " ").lowercased()
}
