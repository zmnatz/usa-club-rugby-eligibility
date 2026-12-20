import Foundation

/// The published files kept on the device, so the app and its intents answer from disk,
/// offline and without waiting on the network.
///
/// `sync()` downloads the files every answer needs (the index, the player index, the
/// competitions and seasons lists, the season's fixtures and every club's verdicts) into a staging directory and
/// swaps it in whole, so a reader never sees half of one night's data and half of
/// another's. Anything else (a competition, its matches, a club's record) is read from the site the first
/// time it is asked for and kept until the next night's data replaces it.
public actor PublishedStore {
  /// What one `sync()` did.
  public enum SyncOutcome: Sendable, Equatable {
    /// The copy on the device was already this night's data.
    case upToDate(generatedAt: String)
    /// A newer night's data replaced it.
    case updated(generatedAt: String)
  }

  /// Files that every sync downloads. `seasons.json` may be missing, in data with no
  /// Locked Season yet.
  static let coreFiles = ["players.json", "competitions.json", "seasons.json", "fixtures.json"]

  private let remote: any PublishedSource
  private let root: URL
  private let maxConcurrentDownloads: Int
  private var memo: [String: any Sendable] = [:]

  /// - Parameters:
  ///   - remote: Where the files come from.
  ///   - cacheDirectory: A directory the store owns, e.g. in the App Group container so the
  ///     app, widgets and intents share one copy.
  public init(remote: any PublishedSource, cacheDirectory: URL, maxConcurrentDownloads: Int = 8) {
    self.remote = remote
    self.root = cacheDirectory
    self.maxConcurrentDownloads = maxConcurrentDownloads
  }

  private var current: URL { root.appending(path: "current", directoryHint: .isDirectory) }

  /// When the data on the device was calculated, or nil before the first sync.
  public func cachedGeneratedAt() -> String? {
    let url = current.appending(path: "index.json")
    guard let data = try? Data(contentsOf: url),
      let index = try? JSONDecoder().decode(PublishedIndex.self, from: data)
    else { return nil }
    return index.generatedAt
  }

  /// Brings the device's copy up to the site's. Cheap when nothing changed: one request
  /// for the index.
  @discardableResult
  public func sync(force: Bool = false) async throws -> SyncOutcome {
    let indexData = try await remote.data(at: "index.json")
    let index = try JSONDecoder().decode(PublishedIndex.self, from: indexData)
    if !force, cachedGeneratedAt() == index.generatedAt {
      return .upToDate(generatedAt: index.generatedAt)
    }

    let fileManager = FileManager.default
    let staging = root.appending(path: "staging-\(UUID().uuidString)", directoryHint: .isDirectory)
    try fileManager.createDirectory(at: staging.appending(path: "verdicts"), withIntermediateDirectories: true)
    do {
      for path in Self.coreFiles {
        do {
          try write(try await remote.data(at: path), to: staging.appending(path: path))
        } catch PublishedError.missing(_) where path == "seasons.json" {
          continue
        }
      }
      try await downloadVerdicts(for: index.clubs.map(\.key), into: staging)
      // The index goes last, so a staging directory with one is complete.
      try write(indexData, to: staging.appending(path: "index.json"))

      if fileManager.fileExists(atPath: current.path(percentEncoded: false)) {
        _ = try fileManager.replaceItemAt(current, withItemAt: staging)
      } else {
        try fileManager.createDirectory(at: root, withIntermediateDirectories: true)
        try fileManager.moveItem(at: staging, to: current)
      }
    } catch {
      try? fileManager.removeItem(at: staging)
      throw error
    }
    memo.removeAll()
    return .updated(generatedAt: index.generatedAt)
  }

  private func downloadVerdicts(for keys: [String], into staging: URL) async throws {
    let remote = self.remote
    for batch in stride(from: 0, to: keys.count, by: maxConcurrentDownloads) {
      let slice = keys[batch..<min(batch + maxConcurrentDownloads, keys.count)]
      let files = try await withThrowingTaskGroup(of: (String, Data).self) { group in
        for key in slice {
          group.addTask { (key, try await remote.data(at: "verdicts/\(key).json")) }
        }
        return try await group.reduce(into: [(String, Data)]()) { $0.append($1) }
      }
      for (key, data) in files {
        try write(data, to: staging.appending(path: "verdicts/\(key).json"))
      }
    }
  }

  private func write(_ data: Data, to url: URL) throws {
    try FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: url, options: .atomic)
  }

  /// One published file, decoded: from memory, then the device, then the site (kept on
  /// the device for next time).
  public func file<T: Decodable & Sendable>(_ path: String, as type: T.Type = T.self) async throws -> T {
    if let found = memo[path] as? T { return found }
    let url = current.appending(path: path)
    let data: Data
    if let saved = try? Data(contentsOf: url) {
      data = saved
    } else {
      data = try await remote.data(at: path)
      try? write(data, to: url)
    }
    let decoded = try JSONDecoder().decode(T.self, from: data)
    memo[path] = decoded
    return decoded
  }

  /// Like `file`, but nil when the site has no such file.
  public func optionalFile<T: Decodable & Sendable>(_ path: String, as type: T.Type = T.self) async throws -> T? {
    do {
      return try await file(path, as: type)
    } catch PublishedError.missing(_) {
      return nil
    }
  }
}
