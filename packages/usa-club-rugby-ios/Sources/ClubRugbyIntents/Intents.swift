import AppIntents
import ClubRugbyKit
import Foundation

// One intent for each tool of the MCP server, answering from the data on the device.
// Each returns a value for Shortcuts and speaks a short answer that says how old the
// data is.

/// Registers this package's intents and entities with the app (see App/ClubRugbyApp.swift).
public struct ClubRugbyIntentsPackage: AppIntentsPackage {}

public struct ListClubsIntent: AppIntent {
  public static let title: LocalizedStringResource = "List Clubs"
  public static let description = IntentDescription("The current season's clubs and their sides.")

  @Parameter(title: "Name Contains")
  public var search: String?

  public init() {}

  public func perform() async throws -> some IntentResult & ReturnsValue<[ClubEntity]> & ProvidesDialog {
    let list = try await ClubRugby.shared.listClubs(search: search)
    let clubs = list.clubs.map(ClubEntity.init)
    let names = clubs.prefix(10).map(\.name).joined(separator: ", ")
    let text = "\(clubs.count) clubs in \(list.season)" + (names.isEmpty ? "." : ": \(names)\(clubs.count > 10 ? "…" : ".")")
    return .result(value: clubs, dialog: "\(text)")
  }
}

public struct GetClubEligibilityIntent: AppIntent {
  public static let title: LocalizedStringResource = "Get Club Eligibility"
  public static let description = IntentDescription(
    "A club's eligibility verdicts side by side, or the players with one status.")

  @Parameter(title: "Club")
  public var club: ClubEntity

  @Parameter(title: "Side", description: "A side label such as D1")
  public var side: String?

  @Parameter(title: "Status")
  public var status: VerdictStatusOption?

  public init() {}

  public static var parameterSummary: some ParameterSummary {
    Summary("Get eligibility for \(\.$club)") {
      \.$side
      \.$status
    }
  }

  public func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let file = try await ClubRugby.shared.clubEligibility(club: club.id, side: side, status: status?.status)
    let text = Summaries.club(club.name, file, status: status?.status)
    return .result(value: text, dialog: "\(text)")
  }
}

public struct SearchPlayersIntent: AppIntent {
  public static let title: LocalizedStringResource = "Search Players"
  public static let description = IntentDescription("Find current-season players by name.")

  @Parameter(title: "Name")
  public var name: String

  public init() {}

  public func perform() async throws -> some IntentResult & ReturnsValue<[PlayerEntity]> & ProvidesDialog {
    let service = ClubRugby.shared
    let clubs = try await service.listClubs().clubs
    let players = try await service.searchPlayers(name: name).map { PlayerEntity.from($0, clubs: clubs) }
    let text =
      players.isEmpty
      ? "No players match \(name)."
      : "\(players.count) found: " + players.prefix(5).map(\.name).joined(separator: ", ") + "."
    return .result(value: players, dialog: "\(text)")
  }
}

public struct GetPlayerEligibilityIntent: AppIntent {
  public static let title: LocalizedStringResource = "Get Player Eligibility"
  public static let description = IntentDescription(
    "One player's eligibility on each side of each club they're in the record of.")

  @Parameter(title: "Player")
  public var player: PlayerEntity

  public init() {}

  public static var parameterSummary: some ParameterSummary {
    Summary("Is \(\.$player) eligible?")
  }

  public func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let text = Summaries.player(try await ClubRugby.shared.player(id: player.id))
    return .result(value: text, dialog: "\(text)")
  }
}

public struct ListSeasonsIntent: AppIntent {
  public static let title: LocalizedStringResource = "List Seasons"
  public static let description = IntentDescription("The Locked Seasons published, newest first.")

  public init() {}

  public func perform() async throws -> some IntentResult & ReturnsValue<[String]> & ProvidesDialog {
    let seasons = try await ClubRugby.shared.listSeasons()
    let names = seasons.locked.map(\.season)
    let current = seasons.competitions.first(where: \.current)?.season
    let text =
      (current.map { "Current season \($0). " } ?? "")
      + (names.isEmpty ? "No Locked Seasons yet." : "Locked: " + names.joined(separator: ", ") + ".")
    return .result(value: names, dialog: "\(text)")
  }
}

public struct GetCompetitionIntent: AppIntent {
  public static let title: LocalizedStringResource = "Get Competition"
  public static let description = IntentDescription("A competition's standings and next fixture.")

  @Parameter(title: "Competition")
  public var competition: CompetitionEntity

  @Parameter(title: "Team Contains")
  public var team: String?

  public init() {}

  public func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let file = try await ClubRugby.shared.competition(id: competition.id, team: team)
    let text = Summaries.competition(file)
    return .result(value: text, dialog: "\(text)")
  }
}

public struct GetMatchIntent: AppIntent {
  public static let title: LocalizedStringResource = "Get Match"
  public static let description = IntentDescription(
    "A played match's score, tries and cards: a fixture by id, or a team's latest result.")

  @Parameter(title: "Competition")
  public var competition: CompetitionEntity

  @Parameter(title: "Team Contains")
  public var team: String?

  @Parameter(title: "Fixture ID")
  public var fixture: String?

  public init() {}

  public func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let service = ClubRugby.shared
    let file = try await service.competition(id: competition.id, team: team, played: true)
    let chosen =
      if let fixture { file.fixtures.first { $0.id == fixture } } else {
        file.fixtures.max { $0.dateTime < $1.dateTime }
      }
    guard let chosen else { throw PublishedError.unknownMatch(fixture ?? team ?? competition.name) }
    let match = try await service.match(competition: competition.id, fixture: chosen.id)
    let text = Summaries.match(match, fixture: chosen)
    return .result(value: text, dialog: "\(text)")
  }
}

public struct RefreshDataIntent: AppIntent {
  public static let title: LocalizedStringResource = "Refresh Eligibility Data"
  public static let description = IntentDescription("Download last night's data now.")

  public init() {}

  public func perform() async throws -> some IntentResult & ProvidesDialog {
    let outcome = try await ClubRugby.shared.store.sync()
    let text =
      switch outcome {
      case .upToDate(let at): "Already up to date, as of \(Summaries.asOf(at))."
      case .updated(let at): "Updated to data as of \(Summaries.asOf(at))."
      }
    return .result(dialog: "\(text)")
  }
}
