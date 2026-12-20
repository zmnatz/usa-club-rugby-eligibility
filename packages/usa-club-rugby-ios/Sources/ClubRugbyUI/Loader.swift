import ClubRugbyKit
import SwiftUI

/// Loads a value for a screen, showing progress and errors, and reloading when the data
/// on the device changes.
struct Loader<Value: Sendable, Content: View>: View {
  let id: AnyHashable
  let load: @Sendable () async throws -> Value
  @ViewBuilder let content: (Value) -> Content

  @Environment(AppModel.self) private var model
  @State private var value: Value?
  @State private var error: String?

  var body: some View {
    Group {
      if let value {
        content(value)
      } else if let error {
        ContentUnavailableView {
          Label("Couldn't Load", systemImage: "exclamationmark.triangle")
        } description: {
          Text(error)
        } actions: {
          Button("Try Again") { Task { await reload() } }
        }
      } else {
        ProgressView()
      }
    }
    .task(id: Key(id: id, revision: model.revision)) { await reload() }
  }

  private struct Key: Hashable {
    let id: AnyHashable
    let revision: Int
  }

  private func reload() async {
    do {
      value = try await load()
      error = nil
    } catch {
      self.error = error.localizedDescription
    }
  }
}

/// A verdict status as a colored label.
struct StatusBadge: View {
  let status: VerdictStatus

  var body: some View {
    Text(status.title)
      .font(.caption.weight(.semibold))
      .padding(.horizontal, 8)
      .padding(.vertical, 2)
      .foregroundStyle(.white)
      .background(color, in: Capsule())
      .accessibilityLabel("Status: \(status.title)")
  }

  private var color: Color {
    switch status {
    case .ineligible: .red
    case .doubtful: .purple
    case .caution: .orange
    case .onTrack: .blue
    case .eligible: .green
    case .unknown: .gray
    }
  }
}

/// The footer every list carries: how old the data is.
struct AsOfFooter: View {
  @Environment(AppModel.self) private var model

  var body: some View {
    if let asOf = model.asOf {
      Text("Data as of \(asOf). Updated nightly from the Rugby Xplorer match record.")
    } else {
      Text("Data updates nightly from the Rugby Xplorer match record.")
    }
  }
}
