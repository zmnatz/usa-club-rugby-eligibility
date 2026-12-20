import Foundation
import Testing

@testable import ClubRugbyKit

/// The layout decisions both native apps share, checked against
/// `packages/native-fixtures/presentation.json`, which the Android app's tests read too.
@Suite struct PresentationTests {
  private let golden: [String: Any] = {
    let url = URL(filePath: #filePath)
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
      .appending(path: "native-fixtures/presentation.json")
    let data = try! Data(contentsOf: url)
    return try! JSONSerialization.jsonObject(with: data) as! [String: Any]
  }()

  private func pairs<T>(_ key: String) -> [(String, T)] {
    (golden[key] as! [[Any]]).map { ($0[0] as! String, $0[1] as! T) }
  }

  private func decode<T: Decodable>(_ type: T.Type, _ json: Any) throws -> T {
    try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: json))
  }

  private var utc: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "UTC")!
    return calendar
  }

  @Test func names() {
    for (input, expected) in pairs("shortName") as [(String, String)] { #expect(shortName(input) == expected) }
    for (input, expected) in pairs("lastNameOrder") as [(String, String)] { #expect(lastNameOrder(input) == expected) }
    for (input, expected) in pairs("competitionSortKey") as [(String, String)] {
      #expect(competitionSortKey(input) == expected)
    }
    for (input, expected) in pairs("indexLetter") as [(String, String)] { #expect(indexLetter(input) == expected) }
  }

  @Test func searchesAndSortsLists() throws {
    let clubSearch = golden["clubSearch"] as! [String: Any]
    let clubs = (clubSearch["names"] as! [String]).map { Club(key: $0.lowercased(), name: $0, sides: []) }
    for entry in clubSearch["cases"] as! [[String: Any]] {
      #expect(searchedClubs(clubs, query: entry["query"] as! String).map(\.name) == entry["expected"] as! [String])
    }
    let list = golden["competitionList"] as! [String: Any]
    let comps = try (list["names"] as! [String]).map {
      try decode(
        CompetitionSummary.self,
        ["id": $0, "name": $0, "teams": 0, "results": 0, "fixtures": 0, "hasLadder": false])
    }
    for entry in list["cases"] as! [[String: Any]] {
      #expect(
        searchedCompetitions(comps, query: entry["query"] as! String).map(\.name) == entry["expected"] as! [String])
    }
    #expect(playerSearchMinimum == golden["playerSearchMinimum"] as! Int)
  }

  @Test func naturalOrderSortsNumbersByValue() {
    for entry in golden["numericOrder"] as! [[String: [String]]] {
      let sorted = entry["sorted"]!
      #expect(sorted.shuffled().sorted { $0.localizedStandardCompare($1) == .orderedAscending } == sorted)
    }
  }

  @Test func roundTitles() throws {
    for entry in golden["roundTitle"] as! [[String: Any]] {
      let games = try (entry["dates"] as! [String]).enumerated().map { index, date in
        try decode(
          Fixture.self,
          [
            "id": "f\(index)", "compId": "c", "compName": "C", "season": "s", "dateTime": date,
            "homeTeam": ["name": "A", "score": ""], "awayTeam": ["name": "B", "score": ""],
          ])
      }
      #expect(roundTitle(entry["round"] as! String, games: games, calendar: utc) == entry["title"] as! String)
    }
  }

  @Test func matchesBySideNamesEachSide() throws {
    for entry in golden["matchesBySide"] as! [[String: Any]] {
      let verdict = try decode(
        Verdict.self,
        [
          "playerId": "p", "name": "P", "teamName": "T", "status": "eligible", "eligible": true, "played": 0,
          "substitute": 0, "participation": entry["participation"]!, "otherSides": entry["otherSides"]!,
          "reasons": [], "doubts": [], "pending": [], "cautions": [],
        ])
      #expect(verdict.matchesBySide(entry["label"] as! String) == entry["text"] as! String)
    }
  }

  @Test func filters() throws {
    let statuses = golden["statusFilter"] as! [String: [String]]
    for filter in StatusFilter.allCases {
      let included = VerdictStatus.allCases.filter { filter.includes($0) }.map(\.rawValue).filter { $0 != "unknown" }
      #expect(Set(included) == Set(statuses[filter.rawValue]!))
    }
    let games = golden["gameFilter"] as! [String: [String]]
    let fixture = try decode(
      Fixture.self,
      [
        "id": "f", "compId": "c", "compName": "C", "season": "s", "dateTime": "2026-10-03T17:00:00Z",
        "homeTeam": ["name": "A", "score": ""], "awayTeam": ["name": "B", "score": ""],
      ])
    let club = Club(key: "a", name: "A", sides: [])
    for filter in GameFilter.allCases {
      let included = ["Start", "Sub", "R"].filter { code in
        filter.includes(
          ClubRugby.PlayerGame(
            fixture: fixture, club: club, teamName: "A", side: nil, role: ClubRugby.GameRole(rawValue: code)!))
      }
      #expect(included == games[filter.rawValue]!)
    }
  }

  @Test func tables() throws {
    for entry in golden["poolTitle"] as! [[String: Any]] {
      let pool = try decode(
        LadderPool.self, ["id": "p", "poolName": entry["poolName"]!, "teams": []])
      #expect(poolTitle(pool, totalPools: entry["totalPools"] as! Int) == entry["title"] as? String)
    }
    for pair in golden["formatNumber"] as! [[Any]] {
      #expect(formatNumber((pair[0] as! NSNumber).doubleValue) == pair[1] as! String)
    }
    #expect(standingsColumns.map(\.label) == ["W", "D", "L", "P", "PD"])
    #expect(leaderColumns.map(\.label) == ["Pts", "T", "C", "P", "DG"])
  }

  @Test func notesAppearOnce() throws {
    let notes = golden["notes"] as! [String: [String]]
    let verdict = try decode(
      Verdict.self,
      [
        "playerId": "p", "name": "P", "teamName": "T", "status": "doubtful", "eligible": false, "played": 0,
        "substitute": 0, "participation": 0, "otherSides": [], "reasons": notes["reasons"]!,
        "doubts": notes["doubts"]!, "pending": notes["pending"]!, "cautions": notes["cautions"]!,
      ])
    #expect(verdict.notes == notes["expected"]!)
  }

  @Test func timelineDetailsAndShirts() throws {
    for entry in golden["eventDetail"] as! [[String: Any]] {
      var event = entry["event"] as! [String: Any]
      event["kind"] = event["kind"] ?? "other"
      let fixture = try decode(
        Fixture.self,
        [
          "id": "f", "compId": "c", "compName": "C", "season": "s", "dateTime": "2026-10-03T17:00:00Z",
          "homeTeam": ["name": entry["home"]!, "score": ""], "awayTeam": ["name": entry["away"]!, "score": ""],
        ])
      #expect(eventDetail(try decode(MatchEvent.self, event), fixture: fixture) == entry["text"] as! String)
    }
    for pair in golden["shirtNumber"] as! [[Any]] {
      #expect(shirtNumber(pair[0] as! String) == pair[1] as? Int)
    }
  }
}
