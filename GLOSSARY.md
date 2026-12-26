# Glossary

Eligibility rules follow the current USA Club Rugby Senior Club Regulations (§3.4.2, §3.5). Official guidance is on [USA Club Rugby's eligibility page](https://usaclub.rugby/eligibility/).

**Senior Club Council**:
The Rugby Xplorer entity for senior club rugby (`senior-club-council`, CMS id 90001, type `council`). The root fixture list for club teams, though not a complete one.

**Feed**:
One entity's fixture list from the CMS: the council's, a geographical union's, or a club's. No one feed is complete, so the nightly job merges all three kinds.
_Avoid_: schedule, calendar

**Club**:
The teams sharing a name before their division, with men's and women's sides as separate clubs ("NOVA" and "NOVA Women").

**Side**:
One of a club's teams, ranked by the division at the end of its name ("MD1", "W+D3", "D2 1st XV"). A club's 1st XV ranks above its 2nd XV at the same level.

**Upper Side**:
Any of a club's sides in a higher division than the one being assessed. A lower side's eligibility compares its matches, plus those of every side below it, with the total for all upper sides.
_Avoid_: senior team

**Match Participation Report**:
The Rugby Xplorer CSV export, one row per player per team and competition, carrying `Appearances` / `Played` / `Reserve` / `Substitute` totals and per-round attendance codes. The official count.
_Avoid_: roster dump, match report

**Match Record**:
The lineups and substitutions the CMS holds for each result. It carries no USA IDs or registration data, and it can have gaps: a side with no lineup, with no substitutions entered, or with a substitution off whose player on wasn't recorded.

**Match Participation**:
The number of NCS Qualifying Matches a player entered as a starter or substitute, from the `Played` and `Substitute` columns of a Match Participation Report or counted from the Match Record. The value every eligibility threshold checks.
_Avoid_: appearances, games played

**NCS Qualifying Match**:
A league or local-playoff match that counts toward a player's Match Participation. Super Regionals, National Championships, 7s, friendlies, crossovers, socials, festivals, matches in June or July (the 7s season), and Men's D4 and Women's D3 matches don't count.

**On Track**:
A player who hasn't yet met a two-match minimum but can still reach it, because enough of the side's possible matches remain before Super Regionals. Counted as eligible and shown separately.
_Avoid_: provisionally eligible, pending

**Doubtful**:
An ineligible player whose every reason more matches could still undo, because the fixture list may be incomplete (playoffs and later rounds aren't all entered): short of the two-match minimum with too few fixtures listed, or more matches for the Upper Sides than for the side and those below it. Counted as ineligible and listed with them, with the reason in the notes, but labeled Doubtful. A reason that played matches have settled, such as the four-match limit, makes the player plain Ineligible. Locked Seasons have no Doubtful: their schedules are final.
_Avoid_: possibly ineligible, provisionally ineligible

**Caution**:
A player eligible for a lower side who would lose it for the rest of the season with one more upper-side match: one match short of the limit on any Upper Side, or level with the Upper Sides' total with no fixtures left at or below the side. Counted as eligible and shown separately. Experimental, so users are told to check the official record for uncounted matches.
_Avoid_: at risk

**One-Side Club**:
A club with only one side in the fixture lists, assessed under the two-match minimum. In a Locked Season its side needs no division.

**Name Withheld**:
How the CMS shows a player whose profile isn't public. A hidden profile, not a player: it gets no player record or eligibility row.

**Archive**:
The raw match records and fixture lists the nightly job saves in `archive/`, committed but not published. Everything published is calculated from it.
_Avoid_: cache, snapshot (the snapshot is the published data)

**Season**:
A playing year, named for the two calendar years it spans (2026/2027). It starts in August, not January.
_Avoid_: year, calendar year

**Locked Season**:
A season before the current one. Its archive is read once more as the next season begins and never again, unless the fields requested change or a `--full-history` run asks. Its verdicts are final, under the regulations of that year: a player is eligible or not, with no On Track, Doubtful or Caution.
_Avoid_: archived season, old data

**Unplaced Team**:
A team in a Locked Season that can't be assessed: a round or one-off entry, a team with no division at a club with other teams, or one sharing a division with another name at its club, which leaves that club out. Listed on the season's page.

**Waiver Required**:
A player in a Locked Season who played for more than one club that season. Shown only at the last club they played for, with their other clubs' games listed but not counted.

**Competition**:
A league, playoff or tournament in Rugby Xplorer, with its own CMS id each season ("Capital Men D3" is a new competition every year). Every one in the fixture lists has a page of its own, with its Ladder, results, fixtures and scoring leaders.
_Avoid_: league (for the page), division (a division is a side's level, not a competition)

**Ladder**:
A Competition's table as Rugby Xplorer publishes it, under that competition's own points system. Archived as it is, never calculated here.
_Avoid_: standings (fine on a page, but the data is the ladder)

**Forfeit**:
A game one side didn't play: marked Forfeit in Rugby Xplorer, or entered as a result where one side scored nothing and every score was a penalty try, at least three of them. It counts for the winning side's rostered players and no one else (Reg 3.4(h)).

**Unreported Game**:
A current-season NCS Qualifying Match more than 14 days past kickoff with no result, a result with no lineup for a side, a side that listed more than 15 players with no substitute recorded coming on, or a side whose timeline names a player off without the player on. Listed on the unreported games page for chasing; the two substitution gaps are flags to check, not proven errors.

**National Championship Series (NCS)**:
USA Rugby's postseason competition for Men's Divisions I, II and III and Women's Divisions I and II.
