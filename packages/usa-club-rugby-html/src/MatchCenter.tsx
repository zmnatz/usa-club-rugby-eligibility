import {
  DEFAULT_MATCH_EVENT_FILTERS,
  awaitsRecordedResult,
  type FeedFixture,
  filterMatchEvents,
  fixtureNote,
  fixtureWinner,
  formatDateTime,
  MATCH_EVENT_KINDS,
  type MatchEvent,
  type MatchEventFilters,
  type MatchDetail,
  type MatchSheet,
  type MatchSheetPlayer,
  type MatchSide,
  teamInitials,
} from '@zmnatz/usa-club-rugby-data';
import { type ReactNode, useState } from 'react';
import { useEligibilityLinks } from './links.tsx';

// One played match: the score, each side's team sheet and the match's events, from its
// archived record (`buildMatchDetail` in the data package). The MUI package's MatchCenter
// shows the same.

export interface MatchCenterProps {
  /** The fixture, for its teams, score, date and status. */
  fixture: FeedFixture;
  /** The match's record, or null when Rugby Xplorer has none. */
  detail: MatchDetail | null;
  /** The key of the club each team belongs to, by team name. */
  clubs: Record<string, string>;
  /** Where a club links, when not the host's club route: a past season's pages. */
  clubHref?: (clubKey: string) => string;
  /** Each team's crest, by team name (`ladderCrests`). */
  crests?: Record<string, string>;
  /** Where a player links, by CMS id, or null for a player with no page. Without it,
   *  players aren't links. */
  playerHref?: (playerId: string) => string | null;
  /** Which events show, for a host that keeps them, e.g. in the URL. Without them the
   *  component keeps its own, starting from every event. */
  filters?: MatchEventFilters;
  onFiltersChange?: (filters: MatchEventFilters) => void;
  /** Links for the match, such as where to see it in Rugby Xplorer, shown under the score. */
  links?: ReactNode;
  /** When the data was last loaded (the published index's `generatedAt`). A match past
   *  kickoff with no recorded result then says details load nightly, and when they last did.
   *  Without it, no note. */
  refreshedAt?: string;
}

function Crest({ name, crests, size = 'hero' }: { name: string; crests?: Record<string, string>; size?: 'hero' | 'small' }) {
  const [failed, setFailed] = useState(false);
  const src = crests?.[name];
  const className = size === 'hero' ? 'ec-crest ec-crest--hero' : 'ec-crest';
  return src && !failed ? (
    <img className={className} src={src} alt="" onError={() => setFailed(true)} />
  ) : (
    <span className={`${className} ec-crest--initials`} aria-hidden="true">
      {teamInitials(name)}
    </span>
  );
}

function ClubLink({ name, clubs, clubHref }: Pick<MatchCenterProps, 'clubs' | 'clubHref'> & { name: string }) {
  const { Link, routes } = useEligibilityLinks();
  const key = clubs[name];
  return key ? <Link href={(clubHref ?? routes.club)(key)}>{name}</Link> : name;
}

/** The score, large, each side under its crest. */
function Scoreline({ fixture, clubs, clubHref, crests }: Pick<MatchCenterProps, 'fixture' | 'clubs' | 'clubHref' | 'crests'>) {
  const winner = fixtureWinner(fixture);
  const note = fixtureNote(fixture);
  const team = (which: MatchSide) => {
    const side = which === 'home' ? fixture.homeTeam : fixture.awayTeam;
    const outcome = winner === null ? '' : winner === which ? ' ec-hero-team--won' : ' ec-hero-team--lost';
    return (
      <div className={`ec-hero-team ec-hero-team--${which}${outcome}`}>
        <Crest name={side.name} crests={crests} />
        <span className="ec-hero-name">
          <ClubLink name={side.name} clubs={clubs} clubHref={clubHref} />
        </span>
        <span className="ec-hero-score">{side.score || '–'}</span>
      </div>
    );
  };
  return (
    <section className="ec-card ec-hero" aria-label="Score">
      <div className="ec-hero-teams">
        {team('home')}
        <span className="ec-hero-vs ec-muted" aria-hidden="true">
          vs
        </span>
        {team('away')}
      </div>
      <p className="ec-hero-meta ec-muted ec-small">
        {[fixture.compName, fixture.round, formatDateTime(fixture.dateTime), note].filter(Boolean).join(' · ')}
      </p>
    </section>
  );
}

function PlayerName({ player, playerHref }: { player: MatchSheetPlayer; playerHref?: MatchCenterProps['playerHref'] }) {
  const { Link } = useEligibilityLinks();
  if (player.withheld) return <span className="ec-withheld">{player.name}</span>;
  const href = player.id && playerHref ? playerHref(player.id) : null;
  return href ? <Link href={href}>{player.name}</Link> : player.name;
}

function Roster({ players, playerHref }: { players: MatchSheetPlayer[]; playerHref?: MatchCenterProps['playerHref'] }) {
  return (
    <ol className="ec-roster">
      {players.map((player) => (
        <li key={`${player.id}-${player.shirtNumber}-${player.name}`} className={player.cameOn === false ? 'ec-roster--unused' : undefined}>
          <span className="ec-roster-number ec-muted">{player.shirtNumber}</span>
          <span className="ec-roster-name">
            <PlayerName player={player} playerHref={playerHref} />
          </span>
          {player.cameOn === false && <span className="ec-sr"> (didn&apos;t come on)</span>}
        </li>
      ))}
    </ol>
  );
}

/** One side's starters, substitutes and coaches. */
function TeamSheet({ name, sheet, playerHref }: { name: string; sheet: MatchSheet; playerHref?: MatchCenterProps['playerHref'] }) {
  const unused = sheet.substitutes.some((player) => player.cameOn === false);
  const withheld = [...sheet.starters, ...sheet.substitutes].some((player) => player.withheld);
  return (
    <section className="ec-card ec-team-sheet" aria-label={`${name} team sheet`}>
      <h3>{name}</h3>
      {sheet.starters.length + sheet.substitutes.length === 0 ? (
        <p className="ec-muted">No lineup recorded.</p>
      ) : (
        <>
          <h4>Starters</h4>
          <Roster players={sheet.starters} playerHref={playerHref} />
          {sheet.substitutes.length > 0 && (
            <>
              <h4>Substitutes</h4>
              <Roster players={sheet.substitutes} playerHref={playerHref} />
            </>
          )}
          {unused && <p className="ec-caption ec-muted">Grayed-out substitutes aren&apos;t recorded coming on.</p>}
          {withheld && <p className="ec-caption ec-muted">&ldquo;Name Withheld&rdquo; is a profile that isn&apos;t public in Rugby Xplorer.</p>}
        </>
      )}
      {sheet.coaches.length > 0 && (
        <>
          <h4>Coaches</h4>
          <ul className="ec-roster ec-roster--plain">
            {sheet.coaches.map((coach) => (
              <li key={coach.name}>{coach.name}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function EventRow({ event, fixture, crests }: { event: MatchEvent; fixture: FeedFixture; crests?: Record<string, string> }) {
  const team = event.side === 'home' ? fixture.homeTeam.name : event.side === 'away' ? fixture.awayTeam.name : null;
  return (
    <li className={`ec-event ec-event--${event.kind}${event.side ? ` ec-event--${event.side}` : ''}`}>
      {/* The team leads each event as its crest, named for a screen reader; an event with no team keeps the space. */}
      <span className="ec-event-crest" {...(team ? { role: 'img', 'aria-label': team, title: team } : {})}>
        {team && <Crest name={team} crests={crests} size="small" />}
      </span>
      <span className="ec-event-minute">{event.minute ? `${event.minute}'` : ''}</span>
      <span className="ec-event-body">
        {event.kind === 'substitution' ? (
          <>
            <span className="ec-event-type">{event.type}</span>
            <span>
              {event.on && (
                <>
                  <span className="ec-chip ec-chip--success">On</span> {event.on}{' '}
                </>
              )}
              {event.off && (
                <>
                  <span className="ec-chip ec-chip--default">Off</span> <s>{event.off}</s>
                </>
              )}
            </span>
          </>
        ) : (
          <>
            <span className="ec-event-type">{event.type}</span>
            {event.player && <span>{event.player}</span>}
          </>
        )}
      </span>
    </li>
  );
}

/** The match's events in minute order, filterable by kind and side. */
function Events({
  detail,
  fixture,
  filters,
  onFiltersChange,
  crests,
}: {
  detail: MatchDetail;
  fixture: FeedFixture;
  filters: MatchEventFilters;
  onFiltersChange: (next: MatchEventFilters) => void;
  crests?: Record<string, string>;
}) {
  const { shown, counts } = filterMatchEvents(detail.events, filters);
  // Only the kinds the match has, and the one chosen, so an empty filter isn't offered.
  const kinds = MATCH_EVENT_KINDS.filter(([kind]) => kind === 'all' || counts[kind] > 0 || kind === filters.kind);
  const sides: [MatchEventFilters['side'], string][] = [
    ['all', 'Both teams'],
    ['home', fixture.homeTeam.name],
    ['away', fixture.awayTeam.name],
  ];
  return (
    <section className="ec-card ec-events" aria-labelledby="ec-events-title">
      <h3 id="ec-events-title">Match events</h3>
      {detail.events.length === 0 ? (
        <p className="ec-muted">No events recorded.</p>
      ) : (
        <>
          <fieldset className="ec-segmented">
            <legend className="ec-sr">Kind of event</legend>
            {kinds.map(([kind, label]) => (
              <label key={kind}>
                <input
                  type="radio"
                  name="ec-event-kind"
                  value={kind}
                  checked={filters.kind === kind}
                  onChange={() => onFiltersChange({ ...filters, kind })}
                />
                {label} ({counts[kind]})
              </label>
            ))}
          </fieldset>
          <fieldset className="ec-segmented">
            <legend className="ec-sr">Team</legend>
            {sides.map(([side, label]) => (
              <label key={side}>
                <input
                  type="radio"
                  name="ec-event-side"
                  value={side}
                  checked={filters.side === side}
                  onChange={() => onFiltersChange({ ...filters, side })}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {shown.length === 0 ? (
            <p className="ec-muted">No events match these filters.</p>
          ) : (
            // Without a minute on any event, no column is kept for one.
            <ol className={shown.some((event) => event.minute) ? 'ec-event-list' : 'ec-event-list ec-event-list--untimed'}>
              {shown.map((event, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: events have no id of their own, and the list only filters
                <EventRow key={index} event={event} fixture={fixture} crests={crests} />
              ))}
            </ol>
          )}
          <p className="ec-caption ec-muted">
            An event is put on a team when the player it names is on that team&apos;s sheet. Minutes show where they were entered.
          </p>
        </>
      )}
    </section>
  );
}

/** One played match: the score, both team sheets and the match events. */
export function MatchCenter({ fixture, detail, clubs, clubHref, crests, playerHref, filters, onFiltersChange, links, refreshedAt }: MatchCenterProps) {
  const [own, setOwn] = useState(DEFAULT_MATCH_EVENT_FILTERS);
  const awaiting = refreshedAt !== undefined && awaitsRecordedResult(fixture, new Date(refreshedAt));
  const scored = fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';
  return (
    <div className="ec-stack ec-match">
      <Scoreline fixture={fixture} clubs={clubs} clubHref={clubHref} crests={crests} />
      {links && <p className="ec-match-links">{links}</p>}
      {awaiting && (
        <p className="ec-muted ec-small" role="note">
          {`Match details are loaded nightly, and this match has no recorded result yet. Last refreshed ${formatDateTime(refreshedAt as string)}.`}
        </p>
      )}
      {detail === null ? (
        <section className="ec-card">
          <p className="ec-muted">
            {scored ? 'Rugby Xplorer has no lineup or events for this match.' : 'No lineup or events are recorded for this match yet.'}
          </p>
        </section>
      ) : (
        <div className="ec-match-grid">
          <TeamSheet name={fixture.homeTeam.name} sheet={detail.sheets.home} playerHref={playerHref} />
          <TeamSheet name={fixture.awayTeam.name} sheet={detail.sheets.away} playerHref={playerHref} />
          <Events detail={detail} fixture={fixture} filters={filters ?? own} onFiltersChange={onFiltersChange ?? setOwn} crests={crests} />
        </div>
      )}
    </div>
  );
}
