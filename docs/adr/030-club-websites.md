# A club's own website reads the published data through one entry point

Rocky Gorge's site shows its competitions' tables, its games and its players' histories. It worked these out from the published files itself: which competitions the club is in, each team's crest, and every player's games. Any other club's site would need the same code, so it is in the data package, as `createClubSite` in `@zmnatz/usa-club-rugby-data/club`.

Decisions, so they are not "fixed" later:

- **An entry point, not a package.** It is a few hundred lines over the published client, and one more package is one more thing to release and approve. It takes the club's key and has no defaults for any club.
- **`competitions.json` names each competition's clubs.** Without it, finding a club's competitions meant reading every season's fixtures. The field is optional in the type, since older published data has none.
- **An index of which competitions each player is in, `player-competitions/<shard>.json`.** `players.json` and `player(id)` cover only Qualifying Matches, so a player's 7s, playoff and lower-division games weren't findable without reading every competition: 141 files for one region took a new server about 15 seconds. Half of players are in at most two competitions, and 95% in at most eight.
- **An index, not finished histories.** Histories for every player would be about 160 MB, twice the files they come from, since each match repeats for everyone in it. The index is about 3 MB.
- **64 files, by a hash of the player's id.** One lookup reads about 50 KB. All 64 are always published, so a missing file means the data is older than the index, not that the player is unknown.
- **The live match has its own query.** The nightly query doesn't read `isLive`. Adding it would change the query's hash and make the job read the whole archive again.
- **Coached games aren't in a history.** Team sheets are published without coaches' ids.
