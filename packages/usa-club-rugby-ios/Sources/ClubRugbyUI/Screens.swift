import ClubRugbyKit
import SwiftUI

/// The app: Search (clubs and players) and Competitions, each a navigation stack.
public struct RootView: View {
  @State private var model: AppModel

  public init(model: AppModel) {
    _model = State(initialValue: model)
  }

  public var body: some View {
    @Bindable var model = model
    TabView(selection: $model.tab) {
      Tab("Competitions", systemImage: "trophy", value: AppTab.competitions) {
        NavigationStack(path: $model.competitionsPath) { CompetitionsView().destinations() }
      }
      Tab(value: AppTab.search, role: .search) {
        NavigationStack(path: $model.searchPath) { SearchView().destinations() }
      }
    }
    .environment(model)
    .task { await model.start() }
    .onOpenURL { model.open($0) }
  }
}

extension View {
  func destinations() -> some View {
    navigationDestination(for: Route.self) { route in
      switch route {
      case .club(let key): ClubView(key: key)
      case .player(let id): PlayerView(id: id)
      case .competition(let id): CompetitionView(id: id)
      case .match(let competition, let fixture): MatchView(competition: competition, fixture: fixture)
      }
    }
  }

  /// A Share button for the same page on the site.
  func shareToolbar(_ path: String) -> some View {
    toolbar {
      ToolbarItem(placement: .primaryAction) {
        ShareLink(item: Site.url(path))
      }
    }
  }

  /// Hides the bottom tab bar on screens pushed past the root tabs.
  func hidesTabBar() -> some View {
    #if os(iOS)
      toolbar(.hidden, for: .tabBar)
    #else
      self
    #endif
  }
}
