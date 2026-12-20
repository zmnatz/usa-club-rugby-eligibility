import Foundation

/// A `clubrugby://` link, the same ones the Android app opens: `clubs`, `search?q=<name>`,
/// `competitions`, `club/<key>`, `player/<cms-id>`, `competition/<cms-id>` and
/// `match/<competition-id>/<fixture-id>`.
public enum DeepLink: Equatable, Sendable {
  case clubs
  case search(String?)
  case competitions
  case club(String)
  case player(String)
  case competition(String)
  case match(competition: String, fixture: String)

  public static let scheme = "clubrugby"

  /// The link a URL names, or nil when it isn't one.
  public init?(url: URL) {
    guard url.scheme?.lowercased() == Self.scheme,
      let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
    else { return nil }
    // In clubrugby://club/x the host is "club" and the path "/x".
    let parts = ([components.host ?? ""] + components.path.split(separator: "/").map(String.init))
      .filter { !$0.isEmpty }
    switch parts.first {
    case "clubs" where parts.count == 1: self = .clubs
    case "competitions" where parts.count == 1: self = .competitions
    case "search" where parts.count == 1:
      let query = components.queryItems?.first { $0.name == "q" }?.value
      self = .search(query.flatMap { $0.isEmpty ? nil : $0 })
    case "club" where parts.count == 2: self = .club(parts[1])
    case "player" where parts.count == 2: self = .player(parts[1])
    case "competition" where parts.count == 2: self = .competition(parts[1])
    case "match" where parts.count == 3: self = .match(competition: parts[1], fixture: parts[2])
    default: return nil
    }
  }
}
