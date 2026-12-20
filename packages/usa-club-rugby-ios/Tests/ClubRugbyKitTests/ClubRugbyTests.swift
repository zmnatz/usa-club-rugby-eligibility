import Foundation
import Testing

@testable import ClubRugbyKit

// Fixtures/data is a trimmed copy of a real `public/data`: two clubs, a dozen players a
// side, one current competition with two match records, and Alan Aguilar's games (his
// rows of `clubs/chicago-griffins.json` and their fixtures).

let fixtures = Bundle.module.resourceURL!.appending(path: "Fixtures/data")
let generatedAt = "2026-12-19T11:18:01.821Z"
let competitionId = "KPZzvnWvjY3nREkc7"
let alanAguilar = "pXAr2fwCRZKw3Y4v2"

/// A source that counts its reads, to show what the store asks the site for.
final class CountingSource: PublishedSource, @unchecked Sendable {
  let inner: DirectorySource
  private let lock = NSLock()
  private var reads: [String] = []

  init(root: URL) { inner = DirectorySource(root: root) }

  func data(at path: String) async throws -> Data {
    lock.withLock { reads.append(path) }
    return try await inner.data(at: path)
  }

  var paths: [String] { lock.withLock { reads } }
}

func temporaryDirectory() -> URL {
  FileManager.default.temporaryDirectory.appending(path: "ClubRugbyTests-\(UUID().uuidString)")
}

func service(source: (any PublishedSource)? = nil) -> ClubRugby {
  ClubRugby(
    store: PublishedStore(remote: source ?? DirectorySource(root: fixtures), cacheDirectory: temporaryDirectory()))
}

@Suite struct StoreTests {
  @Test func syncDownloadsTheCoreFilesThenOnlyTheIndex() async throws {
    let source = CountingSource(root: fixtures)
    let store = PublishedStore(remote: source, cacheDirectory: temporaryDirectory())

    #expect(await store.cachedGeneratedAt() == nil)
    #expect(try await store.sync() == .updated(generatedAt: generatedAt))
    #expect(Set(source.paths) == [
      "index.json", "players.json", "competitions.json", "seasons.json", "fixtures.json",
      "verdicts/akron-women.json", "verdicts/chicago-griffins.json",
    ])
    #expect(await store.cachedGeneratedAt() == generatedAt)

    #expect(try await store.sync() == .upToDate(generatedAt: generatedAt))
    #expect(source.paths.count == 8)
  }

  @Test func answersFromTheDeviceAfterSync() async throws {
    let source = CountingSource(root: fixtures)
    let service = ClubRugby(store: PublishedStore(remote: source, cacheDirectory: temporaryDirectory()))
    try await service.store.sync()
    let synced = source.paths.count

    _ = try await service.player(id: alanAguilar)
    _ = try await service.clubEligibility(club: "akron-women")
    #expect(source.paths.count == synced)
  }

  @Test func fetchesACompetitionOnceWhenFirstAsked() async throws {
    let source = CountingSource(root: fixtures)
    let cache = temporaryDirectory()
    try await PublishedStore(remote: source, cacheDirectory: cache).sync()

    let fresh = ClubRugby(store: PublishedStore(remote: source, cacheDirectory: cache))
    _ = try await fresh.competition(id: competitionId)
    _ = try await ClubRugby(store: PublishedStore(remote: source, cacheDirectory: cache)).competition(id: competitionId)
    #expect(source.paths.filter { $0 == "competitions/\(competitionId).json" }.count == 1)
  }

  @Test func aFailedSyncKeepsTheDataItHad() async throws {
    let cache = temporaryDirectory()
    let store = PublishedStore(remote: DirectorySource(root: fixtures), cacheDirectory: cache)
    try await store.sync()

    let broken = PublishedStore(remote: MissingVerdicts(), cacheDirectory: cache)
    await #expect(throws: PublishedError.self) { try await broken.sync(force: true) }
    #expect(await broken.cachedGeneratedAt() == generatedAt)
    let leftovers = try FileManager.default.contentsOfDirectory(atPath: cache.path(percentEncoded: false))
    #expect(leftovers == ["current"])
  }
}

/// The fixtures, but with no club's verdicts.
struct MissingVerdicts: PublishedSource {
  func data(at path: String) async throws -> Data {
    if path.hasPrefix("verdicts/") { throw PublishedError.missing(path) }
    return try await DirectorySource(root: fixtures).data(at: path)
  }
}

@Suite struct QueryTests {
  @Test func listsClubs() async throws {
    let list = try await service().listClubs()
    #expect(list.season == "2026/2027")
    #expect(list.clubs.map(\.key) == ["akron-women", "chicago-griffins"])
    #expect(try await service().listClubs(search: "griff").clubs.map(\.key) == ["chicago-griffins"])
  }

  @Test func filtersAClubsVerdictsBySideAndStatus() async throws {
    let all = try await service().clubEligibility(club: "chicago-griffins")
    #expect(all.sides.map(\.label) == ["D1", "D2", "D3"])

    let d1 = try await service().clubEligibility(club: "chicago-griffins", side: "d1", status: .eligible)
    #expect(d1.sides.map(\.label) == ["D1"])
    #expect(!d1.sides[0].players.isEmpty)
    #expect(d1.sides[0].players.allSatisfy { $0.status == .eligible })
    #expect(d1.sides[0].summary == all.sides[0].summary)
  }

  @Test func listsAPlayersGamesNewestFirst() async throws {
    let games = try await service().playerGames(id: alanAguilar)
    #expect(games.count == 9)
    let dates = games.map { $0.fixture.date ?? .distantPast }
    #expect(dates == dates.sorted(by: >))

    // The latest: away at Chicago Blaze for the D1 side, lost 21-46.
    let latest = try #require(games.first)
    #expect(latest.side == "D1")
    #expect(!latest.isHome)
    #expect(latest.opponent == "Chicago Blaze MD1")
    #expect(latest.score?.team == 21 && latest.score?.opponent == 46)
    #expect(Set(games.compactMap(\.side)) == ["D1", "D3"])
    #expect(games.contains { $0.role == .unused })
  }

  @Test func countsAPlayersScoringPoints() async throws {
    let club = service()
    let games = try await club.playerGames(id: alanAguilar)
    // One try in the fixture competition's scoring leaders; his other competitions
    // have no file in the fixtures, so they contribute nothing.
    #expect(await club.playerPoints(id: alanAguilar, games: games) == 5)
  }

  @Test func listsAClubsFixtures() async throws {
    let club = service()
    let teamNames = try await club.club(key: "chicago-griffins").sides.map(\.teamName)
    let fixtures = try await club.clubFixtures(key: "chicago-griffins")
    // The fixture files hold the Griffins' nine games (MD1 and MD3 sides) and no others.
    #expect(fixtures.count == 9)
    #expect(fixtures.allSatisfy { teamNames.contains($0.homeTeam.name) || teamNames.contains($0.awayTeam.name) })
  }

  @Test func sortsPlayersMostUrgentFirst() async throws {
    let file = try await service().clubEligibility(club: "chicago-griffins")
    for side in file.sides {
      #expect(side.players.map(\.status) == side.players.map(\.status).sorted())
    }
  }

  @Test func unknownClubThrows() async throws {
    await #expect(throws: PublishedError.unknownClub("nowhere")) {
      try await service().clubEligibility(club: "nowhere")
    }
  }

  @Test func findsPlayersByPartialNameInAnyOrder() async throws {
    let found = try await service().searchPlayers(name: "aguil al")
    #expect(found.first?.id == alanAguilar)
    #expect(try await service().searchPlayers(name: "zzzz").isEmpty)
  }

  @Test func givesAPlayersVerdictOnEachSide() async throws {
    let profile = try await service().player(id: alanAguilar)
    #expect(profile.name == "Alan Aguilar")
    #expect(profile.generatedAt == generatedAt)
    #expect(profile.clubs.map(\.club.key) == ["chicago-griffins"])
    let d1 = try #require(profile.clubs[0].sides.first { $0.label == "D1" })
    #expect(d1.verdict.status == .eligible)
    #expect(d1.verdict.participation == 6)
  }

  @Test func listsSeasonsAndCompetitions() async throws {
    let seasons = try await service().listSeasons()
    #expect(seasons.locked.map(\.slug).contains("2025-26"))
    #expect(try await service().currentCompetitions().map(\.id) == [competitionId])
    #expect(try await service().searchCompetitions(name: "midwest d1").first?.id == competitionId)
  }

  @Test func filtersACompetitionsFixtures() async throws {
    let all = try await service().competition(id: competitionId)
    let leader = try #require(all.ladder?.ladderPools.first?.teams.first)
    #expect(leader.totalBonusPoints == 9)
    #expect(leader.byes == 0)
    #expect(leader.pointsADJ == 0)
    let results = try await service().competition(id: competitionId, played: true)
    #expect(results.fixtures.allSatisfy { $0.isPlayed })
    let team = try #require(all.fixtures.first?.homeTeam.name)
    let teams = try await service().competition(id: competitionId, team: String(team.prefix(6)).lowercased())
    #expect(!teams.fixtures.isEmpty)
    #expect(teams.fixtures.count <= all.fixtures.count)
  }

  @Test func givesAMatchRecord() async throws {
    let match = try await service().match(competition: competitionId, fixture: "036b0875a536d1922")
    #expect(!match.sheets.home.starters.isEmpty)
    await #expect(throws: PublishedError.unknownMatch("nope")) {
      try await service().match(competition: competitionId, fixture: "nope")
    }
  }
}

@Suite struct TextTests {
  @Test func scoresNames() {
    #expect(SearchText.score(name: "Alan Aguilar", query: "alan aguilar") == 0)
    #expect(SearchText.score(name: "Alan Aguilar", query: "ala") == 1)
    #expect(SearchText.score(name: "Alan Aguilar", query: "agu al") == 2)
    #expect(SearchText.score(name: "Alan Aguilar", query: "guil") == 3)
    #expect(SearchText.score(name: "José Núñez", query: "jose nunez") == 0)
    #expect(SearchText.score(name: "Alan Aguilar", query: "bob") == nil)
  }

  @Test func parsesPublishedTimes() {
    #expect(PublishedDate.parse(generatedAt) != nil)
    #expect(PublishedDate.parse("2027-02-01T17:00:00Z") != nil)
  }

  @Test func saysHowOldAnAnswerIs() async throws {
    let text = Summaries.player(try await service().player(id: alanAguilar))
    #expect(text.hasPrefix("Alan Aguilar, as of Dec 19."))
    #expect(text.contains("Chicago Griffins. D1: Eligible (6 matches)"))
  }

  @Test func summarizesAClub() async throws {
    let file = try await service().clubEligibility(club: "chicago-griffins", side: "D1")
    #expect(Summaries.club("Chicago Griffins", file).contains("D1: 64 of 88 eligible"))
  }
}

/// Decodes every file of a real build, when there is one at the repo's `public/data`
/// (`bun run data`), so a shape the app can't read shows up here.
@Suite struct PublishedDataTests {
  static let root = URL(filePath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent()
    .appending(path: "public/data")
  static let built = FileManager.default.fileExists(atPath: root.appending(path: "verdicts").path(percentEncoded: false))

  @Test(.enabled(if: built)) func decodesEveryCurrentFile() async throws {
    let service = ClubRugby(
      store: PublishedStore(remote: DirectorySource(root: Self.root), cacheDirectory: temporaryDirectory()))
    try await service.store.sync()
    for club in try await service.listClubs().clubs {
      let file = try await service.clubEligibility(club: club.key)
      #expect(file.sides.map(\.label) == club.sides.map(\.label))
      #expect(file.sides.flatMap(\.players).allSatisfy { $0.status != .unknown })
    }
    for competition in try await service.listSeasons().competitions.first(where: \.current)?.competitions ?? [] {
      let file = try await service.competition(id: competition.id)
      if let first = file.fixtures.first(where: \.isPlayed), await service.hasMatch(competition: competition.id, fixture: first.id) {
        _ = try await service.match(competition: competition.id, fixture: first.id)
      }
    }
  }
}

@Suite struct DeepLinkTests {
  @Test func readsEachLink() {
    func link(_ text: String) -> DeepLink? { DeepLink(url: URL(string: text)!) }
    #expect(link("clubrugby://clubs") == .clubs)
    #expect(link("clubrugby://competitions") == .competitions)
    #expect(link("clubrugby://search") == .search(nil))
    #expect(link("clubrugby://search?q=Alan%20Aguilar") == .search("Alan Aguilar"))
    #expect(link("clubrugby://club/chicago-griffins") == .club("chicago-griffins"))
    #expect(link("clubrugby://player/pXAr2fwCRZKw3Y4v2") == .player("pXAr2fwCRZKw3Y4v2"))
    #expect(link("clubrugby://competition/KPZzvnWvjY3nREkc7") == .competition("KPZzvnWvjY3nREkc7"))
    #expect(
      link("clubrugby://match/KPZzvnWvjY3nREkc7/036b0875a536d1922")
        == .match(competition: "KPZzvnWvjY3nREkc7", fixture: "036b0875a536d1922"))
  }

  @Test func ignoresOthers() {
    func link(_ text: String) -> DeepLink? { DeepLink(url: URL(string: text)!) }
    #expect(link("https://example.com/club/x") == nil)
    #expect(link("clubrugby://club") == nil)
    #expect(link("clubrugby://club/a/b") == nil)
    #expect(link("clubrugby://unknown/x") == nil)
  }
}
