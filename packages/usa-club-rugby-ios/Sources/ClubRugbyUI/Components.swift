import ClubRugbyKit
import SwiftUI

// Shared pieces for the screens, made only of SwiftUI's own views: a crest is an
// AsyncImage, a status an SF Symbol in a system color.

/// The site the app's data comes from, for Share links: the data URL without its `data/`.
enum Site {
  static let origin: URL = {
    let configured = (Bundle.main.object(forInfoDictionaryKey: "ClubRugbyDataURL") as? String)
      .flatMap { $0.isEmpty ? nil : URL(string: $0) }
    guard let configured, !configured.isFileURL else { return HTTPSource.defaultBaseURL.deletingLastPathComponent() }
    return configured.deletingLastPathComponent()
  }()

  /// A page of the site, e.g. `club/<key>/`.
  static func url(_ path: String) -> URL { origin.appending(path: path) }
}

/// A team's or club's crest, or a shield where it has none.
func crestImage(_ url: URL?, size: CGFloat = 28) -> some View {
  AsyncImage(url: url) { image in
    image.resizable().scaledToFit()
  } placeholder: {
    Image(systemName: "shield.fill").resizable().scaledToFit().foregroundStyle(.tertiary)
  }
  .frame(width: size, height: size)
  .accessibilityHidden(true)
}

extension VerdictStatus {
  var symbol: String {
    switch self {
    case .ineligible: "xmark.circle.fill"
    case .doubtful: "questionmark.circle.fill"
    case .caution: "exclamationmark.triangle.fill"
    case .onTrack: "arrow.forward.circle.fill"
    case .eligible: "checkmark.circle.fill"
    case .unknown: "circle.dashed"
    }
  }

  var color: Color {
    switch self {
    case .ineligible, .doubtful: .red
    case .caution: .orange
    case .onTrack: .blue
    case .eligible: .green
    case .unknown: .secondary
    }
  }

  /// The status as a label: its symbol in its color, then its name.
  var label: some View {
    Label {
      Text(title)
    } icon: {
      Image(systemName: symbol).foregroundStyle(color)
    }
  }
}

extension Fixture {
  /// The day, e.g. "Sat, Oct 24".
  var shortDate: String? {
    date?.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
  }
}

/// One team's line in a result: crest and name (without its division suffix), its score
/// bold when it won.
func scoreLine(_ team: TeamScore, against other: TeamScore, crests: [String: URL]) -> some View {
  let won = (Int(team.score) ?? 0) > (Int(other.score) ?? 0)
  return LabeledContent {
    Text(team.score).monospacedDigit().fontWeight(won ? .bold : .regular)
  } label: {
    Label {
      Text(shortName(team.name)).fontWeight(won ? .semibold : .regular)
    } icon: {
      crestImage(crests[team.name], size: 22)
    }
  }
}

/// W, L or D in a circle, in green, red or gray.
func resultSymbol(team: Int, opponent: Int) -> Text {
  let (name, color, label): (String, Color, String) =
    team > opponent ? ("w.circle.fill", .green, "Won") : team < opponent ? ("l.circle.fill", .red, "Lost") : ("d.circle.fill", .gray, "Drawn")
  return Text(Image(systemName: name)).foregroundStyle(color).accessibilityLabel(label)
}

/// The letter a list's section index files a sort key under: A to Z, or # for anything else.
func indexLetter(_ key: String) -> String {
  let letter = key.prefix(1).folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).uppercased()
  return ("A"..."Z").contains(letter) && letter.count == 1 ? letter : "#"
}

/// Items, already sorted, in runs by the index letter of their sort key, for a list's
/// sections and its alphabetic quick navigation (`sectionIndexLabel`).
func lettered<T>(_ items: [T], by key: (T) -> String) -> [(letter: String, items: [T])] {
  var runs: [(letter: String, items: [T])] = []
  for item in items {
    let letter = indexLetter(key(item))
    if runs.last?.letter == letter { runs[runs.count - 1].items.append(item) } else { runs.append((letter, [item])) }
  }
  return runs
}

extension View {
  /// Shows a list's alphabetic quick navigation down its trailing edge (iOS only). The
  /// plain style runs its letter sections together, so the list reads as one, as in Contacts.
  func alphabeticIndex() -> some View {
    #if os(iOS)
      listStyle(.plain).listSectionIndexVisibility(.visible)
    #else
      self
    #endif
  }
}

extension Verdict {
  /// The player's matches on every side that has any, named by side in order: "6 D1, 2 D3 matches",
  /// so a verdict that rests on another side's matches says where they were.
  func matchesBySide(_ label: String) -> String {
    let counts = ([(label, participation)] + otherSides.map { ($0.label, $0.participation) })
      .filter { $0.1 > 0 }
      .sorted { $0.0.localizedStandardCompare($1.0) == .orderedAscending }
    guard !counts.isEmpty else { return "No matches" }
    let total = counts.reduce(0) { $0 + $1.1 }
    return counts.map { "\($0.1) \($0.0)" }.joined(separator: ", ") + (total == 1 ? " match" : " matches")
  }
}
