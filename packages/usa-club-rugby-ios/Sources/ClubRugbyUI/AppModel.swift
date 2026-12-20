import ClubRugbyKit
import Foundation
import Observation

/// The app's state: the service, and how the data on the device stands.
@MainActor
@Observable
public final class AppModel {
  public let service: ClubRugby
  public private(set) var generatedAt: String?
  public private(set) var isSyncing = false
  public private(set) var syncError: String?
  /// Bumped after a sync brings new data, so screens reload.
  public private(set) var revision = 0

  /// Which tab shows, each tab's navigation and the search text, here so a
  /// `clubrugby://` link can set them.
  public var tab: AppTab = .search
  public var searchPath: [Route] = []
  public var competitionsPath: [Route] = []
  public var search = ""

  public init(service: ClubRugby = .shared) {
    self.service = service
  }

  /// Loads what's on the device, then brings it up to date.
  public func start() async {
    generatedAt = await service.store.cachedGeneratedAt()
    await sync()
  }

  public func sync(force: Bool = false) async {
    guard !isSyncing else { return }
    isSyncing = true
    defer { isSyncing = false }
    do {
      let outcome = try await service.store.sync(force: force)
      syncError = nil
      switch outcome {
      case .upToDate(let at): generatedAt = at
      case .updated(let at):
        generatedAt = at
        revision += 1
      }
    } catch {
      syncError = error.localizedDescription
    }
  }

  public var asOf: String? { generatedAt.map(Summaries.asOf) }

  /// Shows what a `clubrugby://` link names, on top of its tab's root screen.
  public func open(_ url: URL) {
    guard let link = DeepLink(url: url) else { return }
    switch link {
    case .clubs: show(.search, [])
    case .search(let query):
      if let query { search = query }
      show(.search, [])
    case .competitions: show(.competitions, [])
    case .club(let key): show(.search, [.club(key)])
    case .player(let id): show(.search, [.player(id)])
    case .competition(let id): show(.competitions, [.competition(id)])
    case .match(let competition, let fixture):
      show(.competitions, [.competition(competition), .match(competition: competition, fixture: fixture)])
    }
  }

  private func show(_ tab: AppTab, _ path: [Route]) {
    self.tab = tab
    switch tab {
    case .search: searchPath = path
    case .competitions: competitionsPath = path
    }
  }
}

public enum AppTab: Hashable {
  /// Clubs and players, found by name; with nothing typed, every club.
  case search
  case competitions
}

/// Where a screen leads.
public enum Route: Hashable {
  case club(String)
  case player(String)
  case competition(String)
  case match(competition: String, fixture: String)
}
