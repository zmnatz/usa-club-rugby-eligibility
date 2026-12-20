import AppIntents
import ClubRugbyIntents

/// Phrases Siri knows without setup. Each phrase must name the app; a parameter in one must
/// be an entity or enum, so Siri asks which club or player when it isn't said.
struct ClubRugbyShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: GetPlayerEligibilityIntent(),
      phrases: [
        "Is \(\.$player) eligible in \(.applicationName)",
        "Check \(\.$player) in \(.applicationName)",
        "Check a player's eligibility in \(.applicationName)",
      ],
      shortTitle: "Player Eligibility",
      systemImageName: "person.crop.circle.badge.checkmark"
    )
    AppShortcut(
      intent: GetClubEligibilityIntent(),
      phrases: [
        "Check \(\.$club) eligibility in \(.applicationName)",
        "Who's eligible at \(\.$club) in \(.applicationName)",
        "Check a club's eligibility in \(.applicationName)",
      ],
      shortTitle: "Club Eligibility",
      systemImageName: "shield.checkered"
    )
    AppShortcut(
      intent: GetCompetitionIntent(),
      phrases: [
        "Show \(\.$competition) standings in \(.applicationName)",
        "Show competition standings in \(.applicationName)",
      ],
      shortTitle: "Standings",
      systemImageName: "list.number"
    )
    AppShortcut(
      intent: RefreshDataIntent(),
      phrases: ["Refresh \(.applicationName)"],
      shortTitle: "Refresh Data",
      systemImageName: "arrow.clockwise"
    )
  }
}
