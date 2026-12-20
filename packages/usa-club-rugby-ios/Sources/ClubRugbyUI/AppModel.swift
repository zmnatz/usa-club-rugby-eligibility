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
}

/// Where a screen leads.
public enum Route: Hashable {
  case club(String)
  case player(String)
  case competition(String)
  case match(competition: String, fixture: String)
}
