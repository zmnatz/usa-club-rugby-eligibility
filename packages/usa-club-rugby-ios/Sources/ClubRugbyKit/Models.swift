import Foundation

// The published files the app reads, as `@zmnatz/usa-club-rugby-data` writes them
// (its `data.ts` lists them). Only the fields the app uses are decoded, so a field the
// data package adds doesn't break an installed app.

// MARK: - index.json

/// `index.json`: the current season's clubs, and when the data was calculated.
public struct PublishedIndex: Codable, Sendable, Equatable {
  public let generatedAt: String
  public let season: String
  public let clubs: [Club]
}

/// A club and its sides, highest division first.
public struct Club: Codable, Sendable, Hashable, Identifiable {
  /// The club's page path and file name, e.g. "rocky-gorge".
  public let key: String
  public let name: String
  public let sides: [Side]
  /// The club's crest, when its ladders have one that isn't the CMS's placeholder.
  public let crest: String?

  public var id: String { key }

  public init(key: String, name: String, sides: [Side], crest: String? = nil) {
    self.key = key
    self.name = name
    self.sides = sides
    self.crest = crest
  }
}

/// One of a club's teams, e.g. "Rocky Gorge MD1" labeled "D1".
public struct Side: Codable, Sendable, Hashable {
  public let teamName: String
  public let label: String
}

// MARK: - players.json

/// `players.json`: which clubs each player is in the record of, by CMS id.
public struct PlayersFile: Codable, Sendable {
  public let season: String
  public let players: [String: PlayerIndexEntry]
}

public struct PlayerIndexEntry: Codable, Sendable, Hashable {
  public let name: String
  /// Club keys.
  public let clubs: [String]
}

// MARK: - verdicts/<key>.json

/// Where a player stands on a side, most urgent first.
public enum VerdictStatus: String, Codable, Sendable, CaseIterable, Comparable {
  case ineligible
  case doubtful
  case caution
  case onTrack = "on-track"
  case eligible
  /// A status this version of the app doesn't know.
  case unknown

  public init(from decoder: any Decoder) throws {
    let raw = try decoder.singleValueContainer().decode(String.self)
    self = VerdictStatus(rawValue: raw) ?? .unknown
  }

  public var rank: Int { Self.allCases.firstIndex(of: self) ?? Self.allCases.count }

  public static func < (lhs: VerdictStatus, rhs: VerdictStatus) -> Bool { lhs.rank < rhs.rank }

  public var title: String {
    switch self {
    case .ineligible: "Ineligible"
    case .doubtful: "Doubtful"
    case .caution: "Caution"
    case .onTrack: "On Track"
    case .eligible: "Eligible"
    case .unknown: "Unknown"
    }
  }
}

/// `verdicts/<key>.json`: one club's verdicts side by side, as of `generatedAt`.
public struct VerdictsFile: Codable, Sendable, Equatable {
  public let season: String
  public let generatedAt: String
  public let club: String
  public let sides: [VerdictSide]
}

public struct VerdictSide: Codable, Sendable, Equatable, Hashable {
  public let label: String
  public let teamName: String
  public let summary: DivisionSummary
  public let players: [Verdict]
}

public struct DivisionSummary: Codable, Sendable, Equatable, Hashable {
  public let total: Int
  public let eligible: Int
  public let onTrack: Int
  public let caution: Int
  public let competitions: [String]
}

/// One player's verdict on one side.
public struct Verdict: Codable, Sendable, Equatable, Hashable, Identifiable {
  public let playerId: String
  public let name: String
  public let teamName: String
  public let status: VerdictStatus
  public let eligible: Bool
  public let played: Int
  public let substitute: Int
  /// Match Participation on this side: played plus substitute.
  public let participation: Int
  public let otherSides: [OtherSide]
  public let reasons: [String]
  public let doubts: [String]
  public let pending: [String]
  public let cautions: [String]

  public var id: String { "\(teamName)/\(playerId)" }

  public struct OtherSide: Codable, Sendable, Equatable, Hashable {
    public let label: String
    public let participation: Int
  }
}

// MARK: - seasons.json

public struct SeasonsFile: Codable, Sendable {
  public let seasons: [LockedSeason]
}

/// A Locked Season: one whose verdicts are final.
public struct LockedSeason: Codable, Sendable, Hashable, Identifiable {
  /// As the CMS names it, e.g. "2025/2026".
  public let season: String
  /// e.g. "2025-26".
  public let slug: String
  public let clubs: Int
  public let unplacedTeams: Int

  public var id: String { slug }
}

// MARK: - competitions.json, competitions/<id>.json

public struct CompetitionsFile: Codable, Sendable {
  public let seasons: [CompetitionSeason]
}

public struct CompetitionSeason: Codable, Sendable, Hashable, Identifiable {
  public let season: String
  public let slug: String
  public let current: Bool
  public let competitions: [CompetitionSummary]

  public var id: String { slug }
}

public struct CompetitionSummary: Codable, Sendable, Hashable, Identifiable {
  public let id: String
  public let name: String
  public let teams: Int
  public let results: Int
  public let fixtures: Int
  public let hasLadder: Bool
}

/// `competitions/<id>.json`: a competition's ladder, fixtures and scoring leaders.
public struct CompetitionFile: Codable, Sendable, Equatable {
  public let id: String
  public let name: String
  public let season: String
  public let current: Bool?
  public let ladder: Ladder?
  public let fixtures: [Fixture]
  public let clubs: [String: String]?
  public let leaders: Leaders?
}

public struct Fixture: Codable, Sendable, Hashable, Identifiable {
  public let id: String
  public let compId: String
  public let compName: String
  public let season: String
  public let dateTime: String
  public let round: String?
  public let status: String?
  public let homeTeam: TeamScore
  public let awayTeam: TeamScore

  /// Both scores are in.
  public var isPlayed: Bool { !homeTeam.score.isEmpty && !awayTeam.score.isEmpty }

  public var date: Date? { PublishedDate.parse(dateTime) }
}

public struct TeamScore: Codable, Sendable, Hashable {
  public let name: String
  public let score: String
}

/// A competition's ladder as the CMS gives it.
public struct Ladder: Codable, Sendable, Equatable, Hashable {
  public let hasPools: Bool
  public let ladderPools: [LadderPool]
}

public struct LadderPool: Codable, Sendable, Equatable, Hashable, Identifiable {
  public let id: String
  /// "pool-default" for a competition with no pools.
  public let poolName: String
  public let teams: [LadderTeam]
}

public struct LadderTeam: Codable, Sendable, Equatable, Hashable, Identifiable {
  public let id: String
  public let name: String
  /// The team's crest, which may be the CMS's placeholder: see `Crest.url`.
  public let crest: String?
  public let position: Double
  public let matchesPlayed: Double
  public let matchesWon: Double
  public let matchesLost: Double
  public let matchesDrawn: Double
  public let byes: Double?
  public let pointsFor: Double
  public let pointsAgainst: Double
  public let pointsDifference: Double
  public let totalBonusPoints: Double?
  public let pointsADJ: Double?
  public let totalMatchPoints: Double
}

public struct Leaders: Codable, Sendable, Equatable, Hashable {
  public let games: Int
  public let players: [ScoringLeader]
}

public struct ScoringLeader: Codable, Sendable, Equatable, Hashable, Identifiable {
  public let playerId: String
  public let name: String
  public let team: String
  public let tries: Int
  public let conversions: Int
  public let penaltyGoals: Int
  public let dropGoals: Int
  public let points: Int
  public let games: Int

  public var id: String { "\(team)/\(playerId)" }
}

// MARK: - competitions/<id>.matches.json

public struct MatchesFile: Codable, Sendable {
  public let id: String
  public let matches: [String: MatchDetail]
}

/// A played match's team sheets and events.
public struct MatchDetail: Codable, Sendable, Equatable, Hashable, Identifiable {
  public let id: String
  public let dateTime: String
  public let venue: String
  public let sheets: Sheets
  public let events: [MatchEvent]

  public struct Sheets: Codable, Sendable, Equatable, Hashable {
    public let home: MatchSheet
    public let away: MatchSheet
  }
}

public struct MatchSheet: Codable, Sendable, Equatable, Hashable {
  public let starters: [SheetPlayer]
  public let substitutes: [SheetPlayer]
}

public struct SheetPlayer: Codable, Sendable, Equatable, Hashable {
  /// The CMS player id; empty for a coach.
  public let id: String
  public let name: String
  public let position: String
  public let shirtNumber: String
  public let withheld: Bool
  public let cameOn: Bool?
}

public struct MatchEvent: Codable, Sendable, Equatable, Hashable {
  public let minute: String?
  /// "score", "miss", "substitution", "card" or "other".
  public let kind: String
  /// The CMS's type, e.g. "Try".
  public let type: String
  public let player: String?
  public let on: String?
  public let off: String?
  /// "home", "away", or nil when the record doesn't say.
  public let side: String?
}

/// `clubs/<key>.json`: a club's Match Participation, one row for each player, team and
/// competition, with the fixtures they were named for.
public struct ClubRecordFile: Codable, Sendable {
  public let season: String
  public let generatedAt: String
  public let rows: [ParticipationRow]
}

public struct ParticipationRow: Codable, Sendable, Hashable {
  public let playerId: String
  public let teamName: String
  public let competition: String
  /// Fixture id to how they took part: "Start", "Sub" (came on) or "R" (named, didn't come on).
  public let rounds: [String: String]
}

/// `fixtures.json`: every fixture of the current season, played or not.
public struct FixturesFile: Codable, Sendable {
  public let season: String
  public let fixtures: [Fixture]
}

// MARK: - Crests

public enum Crest {
  /// A crest's address, or nil for none or the CMS's generic placeholder (which most teams
  /// carry instead of a logo).
  public static func url(_ crest: String?) -> URL? {
    guard let crest, !crest.contains("/NonVideo/") else { return nil }
    return URL(string: crest)
  }
}

// MARK: - Dates

public enum PublishedDate {
  /// A published time, e.g. "2026-12-19T11:18:01.821Z" or "2027-02-01T17:00:00Z".
  public static func parse(_ text: String) -> Date? {
    if let date = try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)) {
      return date
    }
    return try? Date(text, strategy: Date.ISO8601FormatStyle())
  }
}
