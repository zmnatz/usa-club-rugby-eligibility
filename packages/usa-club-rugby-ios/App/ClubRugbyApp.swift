import AppIntents
import BackgroundTasks
import ClubRugbyIntents
import ClubRugbyKit
import ClubRugbyUI
import SwiftUI

/// The background task that brings the data on the device up to date. Listed in
/// Info.plist under BGTaskSchedulerPermittedIdentifiers (project.yml).
let refreshTaskIdentifier = "clubrugby.refresh"

@main
struct ClubRugbyApp: App {
  @State private var model = AppModel()
  @Environment(\.scenePhase) private var scenePhase

  var body: some Scene {
    WindowGroup {
      RootView(model: model)
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .background { scheduleRefresh() }
    }
    .backgroundTask(.appRefresh(refreshTaskIdentifier)) {
      // The data changes once a night, so one refresh a day keeps it current.
      scheduleRefresh()
      _ = try? await ClubRugby.shared.store.sync()
    }
  }
}

func scheduleRefresh() {
  let request = BGAppRefreshTaskRequest(identifier: refreshTaskIdentifier)
  request.earliestBeginDate = Date(timeIntervalSinceNow: 6 * 60 * 60)
  try? BGTaskScheduler.shared.submit(request)
}

/// The package's intents and entities, registered with the app.
struct ClubRugbyAppIntentsPackage: AppIntentsPackage {
  static var includedPackages: [any AppIntentsPackage.Type] { [ClubRugbyIntentsPackage.self] }
}
