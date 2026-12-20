import Foundation

/// Where the published files come from: the site over HTTPS, or a directory.
public protocol PublishedSource: Sendable {
  /// The bytes of one published file, by its path under the data directory, e.g.
  /// "verdicts/nova.json". Throws `PublishedError.missing` when there is none.
  func data(at path: String) async throws -> Data
}

public enum PublishedError: Error, Equatable, LocalizedError {
  case missing(String)
  case http(String, Int)
  case unknownClub(String)
  case unknownPlayer(String)
  case unknownCompetition(String)
  case unknownMatch(String)

  public var errorDescription: String? {
    switch self {
    case .missing(let path): "No published file \"\(path)\"."
    case .http(let path, let status): "\(path): HTTP \(status)."
    case .unknownClub(let key): "No club \"\(key)\" in the published data."
    case .unknownPlayer(let id): "No player \"\(id)\" in the published record."
    case .unknownCompetition(let id): "No competition \"\(id)\" is published."
    case .unknownMatch(let id): "No match record for fixture \"\(id)\"."
    }
  }
}

/// The published files over HTTPS.
public struct HTTPSource: PublishedSource {
  /// Where the reference deployment publishes its nightly data.
  public static let defaultBaseURL = URL(string: "https://usa-club-rugby-eligibility.netlify.app/data")!

  public let baseURL: URL
  public let session: URLSession

  public init(baseURL: URL = HTTPSource.defaultBaseURL, session: URLSession = .shared) {
    self.baseURL = baseURL
    self.session = session
  }

  public func data(at path: String) async throws -> Data {
    let (data, response) = try await session.data(from: baseURL.appending(path: path))
    let status = (response as? HTTPURLResponse)?.statusCode ?? 200
    if status == 404 { throw PublishedError.missing(path) }
    guard (200..<300).contains(status) else { throw PublishedError.http(path, status) }
    return data
  }
}

/// The published files in a directory: a build's `public/data`, or test fixtures.
public struct DirectorySource: PublishedSource {
  public let root: URL

  public init(root: URL) { self.root = root }

  public func data(at path: String) async throws -> Data {
    let url = root.appending(path: path)
    guard FileManager.default.fileExists(atPath: url.path(percentEncoded: false)) else {
      throw PublishedError.missing(path)
    }
    return try Data(contentsOf: url)
  }
}
