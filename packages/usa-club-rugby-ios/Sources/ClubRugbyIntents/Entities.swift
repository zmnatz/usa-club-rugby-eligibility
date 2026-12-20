import AppIntents
import ClubRugbyKit

// The things Siri, Shortcuts and Spotlight can name: clubs, players and competitions.
// Each query answers from the data on the device (`ClubRugby.shared`).

public struct ClubEntity: AppEntity, Sendable {
  public static let typeDisplayRepresentation: TypeDisplayRepresentation = "Club"
  public static let defaultQuery = ClubQuery()

  /// The club key, e.g. "rocky-gorge".
  public let id: String
  public let name: String
  /// Side labels, e.g. ["D1", "D3"].
  public let sides: [String]

  public init(club: Club) {
    id = club.key
    name = club.name
    sides = club.sides.map(\.label)
  }

  public var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(sides.joined(separator: ", "))")
  }
}

public struct ClubQuery: EntityStringQuery {
  public init() {}

  public func entities(for identifiers: [ClubEntity.ID]) async throws -> [ClubEntity] {
    let clubs = try await ClubRugby.shared.listClubs().clubs
    return identifiers.compactMap { id in clubs.first { $0.key == id }.map(ClubEntity.init) }
  }

  public func entities(matching string: String) async throws -> [ClubEntity] {
    let clubs = try await ClubRugby.shared.listClubs().clubs
    return SearchText.rank(clubs, query: string, name: \.name, limit: 25).map(ClubEntity.init)
  }

  public func suggestedEntities() async throws -> [ClubEntity] {
    try await ClubRugby.shared.listClubs().clubs.map(ClubEntity.init)
  }
}

public struct PlayerEntity: AppEntity, Sendable {
  public static let typeDisplayRepresentation: TypeDisplayRepresentation = "Player"
  public static let defaultQuery = PlayerQuery()

  /// The CMS player id.
  public let id: String
  public let name: String
  /// Club names.
  public let clubs: [String]

  public var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(clubs.joined(separator: ", "))")
  }

  static func from(_ match: ClubRugby.PlayerMatch, clubs: [Club]) -> PlayerEntity {
    PlayerEntity(
      id: match.id, name: match.name,
      clubs: match.clubs.map { key in clubs.first { $0.key == key }?.name ?? key })
  }
}

public struct PlayerQuery: EntityStringQuery {
  public init() {}

  public func entities(for identifiers: [PlayerEntity.ID]) async throws -> [PlayerEntity] {
    var found: [PlayerEntity] = []
    for id in identifiers {
      if let profile = try? await ClubRugby.shared.player(id: id) {
        found.append(PlayerEntity(id: id, name: profile.name, clubs: profile.clubs.map(\.club.name)))
      }
    }
    return found
  }

  public func entities(matching string: String) async throws -> [PlayerEntity] {
    let service = ClubRugby.shared
    let clubs = try await service.listClubs().clubs
    return try await service.searchPlayers(name: string, limit: 25).map { PlayerEntity.from($0, clubs: clubs) }
  }

  public func suggestedEntities() async throws -> [PlayerEntity] { [] }
}

public struct CompetitionEntity: AppEntity, Sendable {
  public static let typeDisplayRepresentation: TypeDisplayRepresentation = "Competition"
  public static let defaultQuery = CompetitionQuery()

  /// The CMS competition id.
  public let id: String
  public let name: String

  public init(_ summary: CompetitionSummary) {
    id = summary.id
    name = summary.name
  }

  public var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

public struct CompetitionQuery: EntityStringQuery {
  public init() {}

  public func entities(for identifiers: [CompetitionEntity.ID]) async throws -> [CompetitionEntity] {
    let all = try await ClubRugby.shared.listSeasons().competitions.flatMap(\.competitions)
    return identifiers.compactMap { id in all.first { $0.id == id }.map(CompetitionEntity.init) }
  }

  public func entities(matching string: String) async throws -> [CompetitionEntity] {
    try await ClubRugby.shared.searchCompetitions(name: string, limit: 25).map(CompetitionEntity.init)
  }

  public func suggestedEntities() async throws -> [CompetitionEntity] {
    try await ClubRugby.shared.currentCompetitions().map(CompetitionEntity.init)
  }
}

/// A verdict status, as a choice in Shortcuts.
public enum VerdictStatusOption: String, AppEnum {
  case ineligible
  case doubtful
  case caution
  case onTrack = "on-track"
  case eligible

  public static let typeDisplayRepresentation: TypeDisplayRepresentation = "Eligibility Status"
  public static let caseDisplayRepresentations: [VerdictStatusOption: DisplayRepresentation] = [
    .ineligible: "Ineligible",
    .doubtful: "Doubtful",
    .caution: "Caution",
    .onTrack: "On Track",
    .eligible: "Eligible",
  ]

  var status: VerdictStatus { VerdictStatus(rawValue: rawValue) ?? .unknown }
}
