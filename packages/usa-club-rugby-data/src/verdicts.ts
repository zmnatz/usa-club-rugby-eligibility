import { clubSeason } from './clubSeason.ts';
import { type VerdictStatus, verdictStatus } from './eligibility.ts';
import type { ScheduleFixture } from './schedule.ts';
import type { ParticipationSnapshot } from './snapshot.ts';
import type { Club, DivisionSummary, PlayerEligibility } from './types.ts';

// A club's verdicts worked out when the data is published, so a reader that can't run
// the rules (a native app, a shortcut) shows the same verdicts the site does. The site
// and the client still work them out from `clubs/<key>.json`; this file carries the
// result, without the rows behind it.

/** One player's verdict on one side, without the rows it was worked out from. */
export interface PublishedVerdict {
  playerId: string;
  name: string;
  /** The team the verdict was built from, e.g. "Rocky Gorge MD1". */
  teamName: string;
  status: VerdictStatus;
  eligible: boolean;
  played: number;
  substitute: number;
  /** Match Participation on this side: played plus substitute. */
  participation: number;
  /** Match Participation on the club's other sides, highest division first. */
  otherSides: { label: string; participation: number }[];
  reasons: string[];
  doubts: string[];
  pending: string[];
  cautions: string[];
}

/** One side's verdicts and summary. */
export interface PublishedVerdictSide {
  label: string;
  teamName: string;
  summary: DivisionSummary;
  players: PublishedVerdict[];
}

/** `verdicts/<key>.json`: one club's current-season verdicts, side by side, as of
 *  `generatedAt`, which is also the time remaining matches are counted from. */
export interface PublishedVerdictsFile {
  season: string;
  generatedAt: string;
  club: string;
  sides: PublishedVerdictSide[];
}

/** A verdict as published: its status and reasons, without the rows. */
export function publishedVerdict(player: PlayerEligibility): PublishedVerdict {
  return {
    playerId: player.playerId,
    name: player.name,
    teamName: player.teamName,
    status: verdictStatus(player),
    eligible: player.eligible,
    played: player.played,
    substitute: player.substitute,
    participation: player.participation,
    otherSides: player.otherSides.map(({ label, participation }) => ({ label, participation })),
    reasons: player.reasons,
    doubts: player.doubts ?? [],
    pending: player.pending,
    cautions: player.cautions,
  };
}

/** A club's published verdicts from its record, as of `generatedAt`. */
export function publishedVerdicts(
  snapshot: ParticipationSnapshot,
  fixtures: ScheduleFixture[],
  club: Club & { key: string },
  generatedAt: string,
): PublishedVerdictsFile {
  const { breakdown } = clubSeason(snapshot, fixtures, club, { now: new Date(generatedAt) });
  return {
    season: snapshot.season,
    generatedAt,
    club: club.key,
    sides: breakdown.sides.map((side) => ({
      label: side.label,
      teamName: side.teamName,
      summary: side.summary,
      players: side.players.map(publishedVerdict),
    })),
  };
}
