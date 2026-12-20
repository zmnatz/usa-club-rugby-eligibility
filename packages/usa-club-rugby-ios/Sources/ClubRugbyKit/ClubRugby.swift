import Foundation

/// The questions the app and its intents answer, one for each tool of the MCP server
/// (`packages/usa-club-rugby-mcp`): list_clubs, get_club_eligibility, search_players,
/// get_player, list_seasons, get_competition and get_match. Every answer comes from the
/// published files, through a `PublishedStore`.
public struct ClubRugby: Sendable {
  public let store: PublishedStore

  public init(store: PublishedStore) { self.store = store }

  /// The app's shared instance: the site's data, kept in the App Group container named
  /// by the `ClubRugbyAppGroup` Info.plist key (so the app and its extensions share one
  /// copy), or in Application Support when there is none. The `ClubRugbyDataURL` key, when
  /// set, names another copy of the published data: a deploy preview's, or a `file://`
  /// directory such as a local build's `public/data` for the Simulator.
  public static let shared: ClubRugby = {
    let fileManager = FileManager.default
    let group = Bundle.main.object(forInfoDictionaryKey: "ClubRugbyAppGroup") as? String
    let dataURL = (Bundle.main.object(forInfoDictionaryKey: "ClubRugbyDataURL") as? String)
      .flatMap { $0.isEmpty ? nil : URL(string: $0) }
    let container =
      group.flatMap { fileManager.containerURL(forSecurityApplicationGroupIdentifier: $0) }
      ?? URL.applicationSupportDirectory
    return ClubRugby(
      store: PublishedStore(
        remote: dataURL.map { url -> any PublishedSource in
          url.isFileURL ? DirectorySource(root: url) : HTTPSource(baseURL: url)
        } ?? HTTPSource(),
        cacheDirectory: container.appending(path: "PublishedData", directoryHint: .isDirectory)))
  }()

  // MARK: list_clubs

  public struct ClubList: Sendable, Equatable {
    public let season: String
    public let generatedAt: String
    public let clubs: [Club]
  }

  /// The current season's clubs, optionally only those whose name or key contains `search`.
  public func listClubs(search: String? = nil) async throws -> ClubList {
    let index = try await store.file("index.json", as: PublishedIndex.self)
    let text = search.map(SearchText.normalize) ?? ""
    let clubs = index.clubs.filter { club in
      text.isEmpty || SearchText.normalize(club.name).contains(text) || club.key.contains(text)
    }
    return ClubList(season: index.season, generatedAt: index.generatedAt, clubs: clubs)
  }

  public func club(key: String) async throws -> Club {
    let index = try await store.file("index.json", as: PublishedIndex.self)
    guard let club = index.clubs.first(where: { $0.key == key }) else { throw PublishedError.unknownClub(key) }
    return club
  }

  /// Every fixture this season involving one of a club's teams, played and to come.
  public func clubFixtures(key: String) async throws -> [Fixture] {
    let club = try await club(key: key)
    let names = Set(club.sides.map(\.teamName))
    let fixtures = try await store.file("fixtures.json", as: FixturesFile.self).fixtures
    return fixtures.filter { names.contains($0.homeTeam.name) || names.contains($0.awayTeam.name) }
  }

  /// Each current-season team's crest, by team name: its club's, from the index.
  public func teamCrests() async throws -> [String: URL] {
    let index = try await store.file("index.json", as: PublishedIndex.self)
    var crests: [String: URL] = [:]
    for club in index.clubs {
      guard let url = Crest.url(club.crest) else { continue }
      for side in club.sides { crests[side.teamName] = url }
    }
    return crests
  }

  // MARK: get_club_eligibility

  /// A club's verdicts side by side, optionally one side (by label, e.g. "D1") or one status.
  public func clubEligibility(
    club key: String, side: String? = nil, status: VerdictStatus? = nil
  ) async throws -> VerdictsFile {
    guard let file = try await store.optionalFile("verdicts/\(key).json", as: VerdictsFile.self) else {
      throw PublishedError.unknownClub(key)
    }
    let sides = file.sides
      .filter { side == nil || $0.label.caseInsensitiveCompare(side!) == .orderedSame }
      .map { item in
        VerdictSide(
          label: item.label, teamName: item.teamName, summary: item.summary,
          players: item.players
            .filter { status == nil || $0.status == status }
            .sorted { ($0.status, $0.name) < ($1.status, $1.name) })
      }
    return VerdictsFile(season: file.season, generatedAt: file.generatedAt, club: file.club, sides: sides)
  }

  // MARK: search_players

  public struct PlayerMatch: Sendable, Equatable, Hashable, Identifiable {
    public let id: String
    public let name: String
    /// Club keys.
    public let clubs: [String]
  }

  /// Current-season players whose name matches `name`, best matches first, at most `limit`.
  public func searchPlayers(name: String, limit: Int = 50) async throws -> [PlayerMatch] {
    let players = try await store.file("players.json", as: PlayersFile.self).players
    return SearchText.rank(
      players.map { PlayerMatch(id: $0.key, name: $0.value.name, clubs: $0.value.clubs) },
      query: name, name: \.name, limit: limit)
  }

  // MARK: get_player

  public struct PlayerProfile: Sendable, Equatable {
    public let id: String
    public let name: String
    public let generatedAt: String
    public let clubs: [PlayerClub]
  }

  /// A player's verdict on each side of one club.
  public struct PlayerClub: Sendable, Equatable, Hashable, Identifiable {
    public let club: Club
    public let sides: [PlayerSide]
    public var id: String { club.key }
  }

  public struct PlayerSide: Sendable, Equatable, Hashable, Identifiable {
    public let label: String
    public let verdict: Verdict
    public var id: String { label }
  }

  /// One player's current-season verdicts at each club they're in the record of.
  public func player(id: String) async throws -> PlayerProfile {
    let players = try await store.file("players.json", as: PlayersFile.self).players
    guard let entry = players[id] else { throw PublishedError.unknownPlayer(id) }
    let index = try await store.file("index.json", as: PublishedIndex.self)
    var clubs: [PlayerClub] = []
    for key in entry.clubs {
      guard let club = index.clubs.first(where: { $0.key == key }),
        let file = try await store.optionalFile("verdicts/\(key).json", as: VerdictsFile.self)
      else { continue }
      let sides = file.sides.compactMap { side in
        side.players.first { $0.playerId == id }.map { PlayerSide(label: side.label, verdict: $0) }
      }
      if !sides.isEmpty { clubs.append(PlayerClub(club: club, sides: sides)) }
    }
    return PlayerProfile(id: id, name: entry.name, generatedAt: index.generatedAt, clubs: clubs)
  }

  /// How a player took part in a game.
  public enum GameRole: String, Sendable, Hashable {
    case started = "Start"
    case sub = "Sub"
    /// Named among the replacements, but didn't come on.
    case unused = "R"

    public var title: String {
      switch self {
      case .started: "Started"
      case .sub: "Sub"
      case .unused: "Not used"
      }
    }
  }

  /// A game a player was named for: the fixture, their team in it and how they took part.
  public struct PlayerGame: Sendable, Hashable, Identifiable {
    public let fixture: Fixture
    public let club: Club
    public let teamName: String
    /// The team's side label, e.g. "D1", when the club's index lists it.
    public let side: String?
    public let role: GameRole
    public var id: String { "\(fixture.id)/\(teamName)" }

    /// Whether the player's team is the home team.
    public var isHome: Bool { fixture.homeTeam.name == teamName }
    public var opponent: String { isHome ? fixture.awayTeam.name : fixture.homeTeam.name }
    /// The player's team's score and the opponent's, when the game has a result.
    public var score: (team: Int, opponent: Int)? {
      guard let home = Int(fixture.homeTeam.score), let away = Int(fixture.awayTeam.score) else { return nil }
      return isHome ? (home, away) : (away, home)
    }
  }

  /// Every game this season a player was named for, at every club, newest first: from each
  /// club's Match Participation (`clubs/<key>.json`) and the season's fixtures.
  public func playerGames(id: String) async throws -> [PlayerGame] {
    let players = try await store.file("players.json", as: PlayersFile.self).players
    guard let entry = players[id] else { throw PublishedError.unknownPlayer(id) }
    let index = try await store.file("index.json", as: PublishedIndex.self)
    let fixtures = try await store.file("fixtures.json", as: FixturesFile.self).fixtures
    let byId = Dictionary(fixtures.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    var games: [PlayerGame] = []
    for key in entry.clubs {
      guard let club = index.clubs.first(where: { $0.key == key }),
        let record = try await store.optionalFile("clubs/\(key).json", as: ClubRecordFile.self)
      else { continue }
      for row in record.rows where row.playerId == id {
        let side = club.sides.first { $0.teamName == row.teamName }?.label
        for (fixtureId, code) in row.rounds {
          guard let fixture = byId[fixtureId], let role = GameRole(rawValue: code) else { continue }
          games.append(PlayerGame(fixture: fixture, club: club, teamName: row.teamName, side: side, role: role))
        }
      }
    }
    return games.sorted { ($0.fixture.date ?? .distantPast) > ($1.fixture.date ?? .distantPast) }
  }

  /// Points a player scored this season, summed over the competitions they were named
  /// in, from each competition's scoring leaders. Competitions whose file can't be
  /// read contribute nothing, as do matches with no scoring record.
  public func playerPoints(id: String, games: [PlayerGame]) async -> Int {
    var total = 0
    for compId in Set(games.map(\.fixture.compId)) {
      let file: CompetitionFile?
      do {
        file = try await store.optionalFile("competitions/\(compId).json", as: CompetitionFile.self)
      } catch {
        continue
      }
      guard let leaders = file?.leaders else { continue }
      total += leaders.players.filter { $0.playerId == id }.reduce(0) { $0 + $1.points }
    }
    return total
  }

  // MARK: list_seasons

  public struct SeasonList: Sendable, Equatable {
    /// The Locked Seasons, newest first.
    public let locked: [LockedSeason]
    /// Every season's competitions, newest first.
    public let competitions: [CompetitionSeason]
  }

  public func listSeasons() async throws -> SeasonList {
    let locked = try await store.optionalFile("seasons.json", as: SeasonsFile.self)?.seasons ?? []
    let competitions = try await store.optionalFile("competitions.json", as: CompetitionsFile.self)?.seasons ?? []
    return SeasonList(locked: locked, competitions: competitions)
  }

  /// The current season's competitions.
  public func currentCompetitions() async throws -> [CompetitionSummary] {
    try await listSeasons().competitions.first(where: \.current)?.competitions ?? []
  }

  /// Competitions in any season whose name matches `name`, best matches first.
  public func searchCompetitions(name: String, limit: Int = 50) async throws -> [CompetitionSummary] {
    let all = try await listSeasons().competitions.flatMap(\.competitions)
    if name.trimmingCharacters(in: .whitespaces).isEmpty { return Array(all.prefix(limit)) }
    return SearchText.rank(all, query: name, name: \.name, limit: limit)
  }

  // MARK: get_competition

  /// A competition's ladder, fixtures and leaders. `team` keeps fixtures with a team whose
  /// name contains it; `played` keeps results (true) or upcoming fixtures (false).
  public func competition(id: String, team: String? = nil, played: Bool? = nil) async throws -> CompetitionFile {
    let listed = try await listSeasons().competitions.contains { $0.competitions.contains { $0.id == id } }
    guard listed, let file = try await store.optionalFile("competitions/\(id).json", as: CompetitionFile.self)
    else { throw PublishedError.unknownCompetition(id) }
    let text = team.map(SearchText.normalize) ?? ""
    let fixtures = file.fixtures.filter { fixture in
      (text.isEmpty
        || [fixture.homeTeam.name, fixture.awayTeam.name].contains { SearchText.normalize($0).contains(text) })
        && (played == nil || fixture.isPlayed == played)
    }
    return CompetitionFile(
      id: file.id, name: file.name, season: file.season, current: file.current,
      ladder: file.ladder, fixtures: fixtures, clubs: file.clubs, leaders: file.leaders)
  }

  // MARK: get_match

  /// A played match's team sheets and events, when the record has them.
  public func match(competition: String, fixture: String) async throws -> MatchDetail {
    let listed = try await listSeasons().competitions.contains { $0.competitions.contains { $0.id == competition } }
    guard listed,
      let file = try await store.optionalFile("competitions/\(competition).matches.json", as: MatchesFile.self),
      let match = file.matches[fixture]
    else { throw PublishedError.unknownMatch(fixture) }
    return match
  }

  /// Whether a played fixture has a match record, without throwing.
  public func hasMatch(competition: String, fixture: String) async -> Bool {
    (try? await match(competition: competition, fixture: fixture)) != nil
  }
}
