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

/// The floating bottom bar: one Liquid Glass pill of options, the selected one marked by a
/// glass thumb that moves to it, as in the system tab bar. All its glass sits in one
/// `GlassEffectContainer`, which is how the system draws several glass shapes together
/// (separate ones asked for updates repeatedly in one frame).
struct GlassPillBar<Option: Hashable>: View {
  let options: [Option]
  @Binding var selection: Option
  let title: (Option) -> String
  @Namespace private var thumb

  var body: some View {
    GlassEffectContainer {
      HStack(spacing: 0) {
        ForEach(options, id: \.self) { option in
          let selected = option == selection
          Button {
            withAnimation(.snappy) { selection = option }
          } label: {
            Text(title(option))
              .font(.subheadline.weight(selected ? .semibold : .regular))
              .foregroundStyle(selected ? Color.primary : Color.secondary)
              .frame(maxWidth: .infinity)
              .padding(.vertical, 10)
              .contentShape(Capsule())
          }
          .buttonStyle(.plain)
          .background {
            if selected {
              Capsule()
                .fill(.clear)
                .glassEffect(.regular.tint(.accentColor.opacity(0.2)).interactive(), in: Capsule())
                .glassEffectID("thumb", in: thumb)
            }
          }
          .accessibilityAddTraits(selected ? .isSelected : [])
        }
      }
      .padding(6)
      .glassEffect(.regular, in: Capsule())
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 8)
  }
}
