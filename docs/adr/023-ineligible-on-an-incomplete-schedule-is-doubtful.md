# Ineligible on an incomplete schedule is Doubtful

Reg 3.5(d)(ii) and Figure 1 compare a player's matches for a lower side and those below it with their matches for the sides above. Until now a player with fewer was ineligible for the lower side, whatever fixtures were left. ADR 000 carried that from Rocky Gorge: "Remaining fixtures never decide whether a player passes the four-match limit or the comparison with upper sides."

That is too strong during the season. The lower side can still play matches that close the gap, and we can't tell how many are left. In the 2026-27 archive, MAC Men D1 and Capital Men D3 each have only empty "Finals" placeholders (3 and 4 fixtures, with no teams and no stage), and later rounds such as a semifinal or a final seem to be entered as they're decided. Which sides qualify (the ladder cutoff) isn't recorded either. So the data can't show how many playoff matches a side will play.

Decisions, so they are not "fixed" later:

- **Still ineligible, but Doubtful.** Two situations can be undone by more matches: short of the two-match minimum with too few fixtures listed, and more matches for the sides above than for this side and below (the balance shortfall). With the remaining fixtures known, these stay in `reasons`, so the player is ineligible and in the ineligible group, with the reason in their notes. When every reason is one of these, they are also copied to a new `doubts` list, and the status is Doubtful (`VerdictStatus` `doubtful`), shown with the red chip and ranked just below Ineligible. The reason says how many matches are needed, how many fixtures are listed, and that there could be more not listed. We would rather say "doubtful" than "ineligible" when we can't see the whole schedule.
- **A settled reason keeps Ineligible.** If any reason is one played matches have settled (the four-match limit, the 66% schedule share, the 2022-25 tie rule), `doubts` is empty and the status is Ineligible.
- **Unknown fixtures keep the plain verdict.** A Locked Season's schedule is final, and a report with no fixture list has nothing to wait for, so there is no `doubts` and no "could be more" wording.
- **Even with no known fixtures left it is Doubtful**, because the playoffs may not be entered yet.
- **Figure 1 is unchanged.** Its rows call the engine with no remaining fixtures and read `eligible`, which these cases leave false.
- **The count is all known fixtures, not only playoffs.** `RemainingMatches` doesn't separate playoffs from league matches. Separating them would need the `open` flag from `possibleFixtures()` carried into the report; this is left for later.

`eligible` and the summary counts don't change. The published verdict gains an optional `doubts` list, so files without it still read, and `VerdictStatus` gains `doubtful`. That is a breaking change to the npm packages, so the next release is a new minor version. It supersedes the last sentence of ADR 000's second bullet on two-match minimums as it applies to the comparison with upper sides.
