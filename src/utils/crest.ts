import { ladderCrests, type PublishedCompetitionFile } from '@zmnatz/usa-club-rugby-data';

// A team's crest, for a page's icon and a feed's image. Crests come from the ladders, which
// leave out the CMS's placeholder, so a team may have none.

/** The crest of the first of these teams that has one in the season's ladders, or null. */
export function teamCrest(teamNames: string[], competitions: Pick<PublishedCompetitionFile, 'ladder'>[]): string | null {
  const crests = Object.assign({}, ...competitions.map((competition) => ladderCrests(competition.ladder)));
  const found = teamNames.find((name) => Object.hasOwn(crests, name));
  return found ? crests[found] : null;
}
