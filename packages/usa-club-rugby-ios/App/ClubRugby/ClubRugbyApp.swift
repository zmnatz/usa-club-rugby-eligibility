import BackgroundTasks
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
        .task {
          #if DEBUG
            // Debug builds open a link passed at launch, for the Simulator, where
            // `simctl openurl` stops to ask first:
            // xcrun simctl launch <device> <bundle-id> -ClubRugbyOpenURL clubrugby://club/<key>
            if let link = UserDefaults.standard.string(forKey: "ClubRugbyOpenURL"),
              let url = URL(string: link)
            {
              model.open(url)
            }
          #endif
        }
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .background { Task { await scheduleRefresh() } }
    }
    .backgroundTask(.appRefresh(refreshTaskIdentifier)) {
      // The data changes once a night, so one refresh a day keeps it current.
      await scheduleRefresh()
      _ = try? await ClubRugby.shared.store.sync()
    }
  }
}

func scheduleRefresh() async {
  let request = BGAppRefreshTaskRequest(identifier: refreshTaskIdentifier)
  request.earliestBeginDate = Date(timeIntervalSinceNow: 6 * 60 * 60)
  try? await BGTaskScheduler.shared.submitTaskRequest(request)
}

// The intents in ClubRugbyIntents need no registration here: the library is linked
// statically, so its App Intents metadata is already part of the app.
