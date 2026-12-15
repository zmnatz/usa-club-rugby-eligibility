# A balance shortfall is a warning while the season is running

Reg 3.5(d)(ii) and Figure 1 compare a player's matches for a lower side and those below it with their matches for the sides above. Until now a player with fewer was ineligible for the lower side, whatever fixtures were left. ADR 000 carried that from Rocky Gorge: "Remaining fixtures never decide whether a player passes the four-match limit or the comparison with upper sides."

That is too strong during the season. The lower side can still play matches that close the gap, and we can't tell how many are left. In the 2026-27 archive, MAC Men D1 and Capital Men D3 each have only empty "Finals" placeholders (3 and 4 fixtures, with no teams and no stage), and later rounds such as a semifinal or a final seem to be entered as they're decided. Which sides qualify (the ladder cutoff) isn't recorded either. So the data can't show how many playoff matches a side will play.

Decisions, so they are not "fixed" later:

- **A shortfall is `pending`, not `reasons`, when the remaining fixtures are known.** The player stays eligible and shows as On Track, with a message giving how many more matches they need, how many fixtures are known to be left, and that there could be more. Even with no known fixtures left it is a warning, because the playoffs may not be entered yet. We would rather under-claim than mark someone definitively ineligible on an incomplete schedule.
- **Unknown fixtures keep the verdict.** A Locked Season's schedule is final, and a report with no fixture list has nothing to wait for, so the shortfall stays a reason there. The 2022-25 tie rule ("half of a player's matches") is only used by Locked Seasons, so it is unchanged.
- **The four-match limit and the 66% schedule share stay verdicts.** A match already played can't be undone, so more fixtures can't help.
- **Figure 1 is unchanged.** Its rows call the engine with no remaining fixtures, so they still read the shortfall as a verdict.
- **The count is all known fixtures, not only playoffs.** `RemainingMatches` doesn't separate playoffs from league matches. Separating them would need the `open` flag from `possibleFixtures()` carried into the report; this is left for later.

This changes published verdicts (some players move from Ineligible to On Track), not the shape of the published JSON. It supersedes the last sentence of ADR 000's second bullet on two-match minimums as it applies to the comparison with upper sides.
