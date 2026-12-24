import type { FeedFixture } from './feeds.ts';
import { crestEntityId } from './rugbyXplorer.ts';
import type { MatchCentreData } from './playerHistory.ts';

// Which competitions are playing, so the nightly job asks only about those. A
// quiet competition's clubs and match records stay as archived until it plays
// again or Sunday's full read. See docs/adr/001-national-coverage.md.

/** A competition is playing if it has a match this many days either side of now. */
export const PLAYING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export function playingCompetitions(fixtures: FeedFixture[], now: Date): Set<string> {
  const playing = new Set<string>();
  for (const fixture of fixtures) {
    if (Math.abs(new Date(fixture.dateTime).getTime() - now.getTime()) <= PLAYING_DAYS * DAY_MS) {
      playing.add(fixture.compId);
    }
  }
  return playing;
}

/** The clubs in any of the competitions. A match record names its clubs by their
 *  crests; a fixture without one is placed by the team names seen in records. */
export function clubsInCompetitions(
  competitions: Set<string>,
  fixtures: FeedFixture[],
  matches: Map<string, MatchCentreData | null>,
): Set<number> {
  const byName = new Map<string, number>();
  const clubs = new Set<number>();
  for (const fixture of fixtures) {
    const record = matches.get(fixture.id)?.fixture;
    for (const side of ['homeTeam', 'awayTeam'] as const) {
      const id = Number(crestEntityId(record?.[side]?.crest));
      if (!id) continue;
      byName.set(fixture[side].name, id);
      if (competitions.has(fixture.compId)) clubs.add(id);
    }
  }
  for (const fixture of fixtures) {
    if (!competitions.has(fixture.compId)) continue;
    for (const team of [fixture.homeTeam, fixture.awayTeam]) {
      const id = byName.get(team.name);
      if (id) clubs.add(id);
    }
  }
  return clubs;
}

/** Whether a run reads everything, playing or not: the first on or after each
 *  Sunday (UTC), so a Sunday run that fails is made up the next night. */
export function isFullReadDue(fullReadAt: string | undefined, now: Date): boolean {
  if (!fullReadAt) return true;
  const sunday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - now.getUTCDay());
  return new Date(fullReadAt).getTime() < sunday;
}
