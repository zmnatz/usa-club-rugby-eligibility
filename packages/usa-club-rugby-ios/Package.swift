// swift-tools-version: 6.2
import Foundation
import PackageDescription

// The iOS app's code, as libraries the app target in project.yml links. ClubRugbyKit and
// ClubRugbyIntents build and test on macOS with only the Command Line Tools. ClubRugbyUI
// needs Xcode (SwiftUI's macros ship with it), so `CLUB_RUGBY_CORE_ONLY=1 swift test`
// leaves it out.
let coreOnly = ProcessInfo.processInfo.environment["CLUB_RUGBY_CORE_ONLY"] != nil

let package = Package(
  name: "ClubRugby",
  platforms: [.iOS("27.0"), .macOS("27.0")],
  products: [
    .library(name: "ClubRugbyKit", targets: ["ClubRugbyKit"]),
    .library(name: "ClubRugbyIntents", targets: ["ClubRugbyIntents"]),
  ] + (coreOnly ? [] : [.library(name: "ClubRugbyUI", targets: ["ClubRugbyUI"])]),
  targets: [
    .target(name: "ClubRugbyKit"),
    .target(name: "ClubRugbyIntents", dependencies: ["ClubRugbyKit"]),
    .testTarget(
      name: "ClubRugbyKitTests",
      dependencies: ["ClubRugbyKit"],
      resources: [.copy("Fixtures")]
    ),
  ] + (coreOnly ? [] : [.target(name: "ClubRugbyUI", dependencies: ["ClubRugbyKit"])])
)
