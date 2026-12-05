import {
  type CompetitionSummary,
  type CompLadder,
  competitionLabel,
  type FeedFixture,
  filterCompetitions,
  fixtureNote,
  fixtureWinner,
  groupFixturesByDay,
  ladderColumns,
  ladderPools,
  matchUrl,
  poolTitle,
  teamInitials,
} from '@zmnatz/usa-club-rugby-data';
import { useState } from 'react';
import { useEligibilityLinks } from './links.tsx';

// A season's competitions, and one competition's standings, results and fixtures. What they
// show is worked out in the data package (`buildCompetitions`, `ladderColumns`,
// `splitFixtures`), shared with the MUI package's.

export interface CompetitionDirectoryProps {
  competitions: CompetitionSummary[];
  /** Text a competition's name must contain, for a host that keeps it, e.g. in the URL.
   *  Without it the directory keeps its own, starting empty. */
  filter?: string;
  onFilterChange?: (filter: string) => void;
  /** Where each competition links, when not the host's `competition` route. With
   *  neither, competitions aren't links. */
  competitionHref?: (id: string) => string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A season's competitions, filterable by name. The links are plain anchors, not the host's
 *  Link, as in the club directory: a season has a hundred or more. */
export function CompetitionDirectory({ competitions, filter, onFilterChange, competitionHref }: CompetitionDirectoryProps) {
  const { routes } = useEligibilityLinks();
  const [own, setOwn] = useState('');
  const text = filter ?? own;
  const href = competitionHref ?? routes.competition;
  const shown = filterCompetitions(competitions, text);

  return (
    <section className="ec-card">
      <div className="ec-row ec-spread" style={{ marginBottom: 16 }}>
        <label className="ec-field ec-search">
          Find a competition
          <input
            className="ec-input"
            type="search"
            placeholder="Union, division or name"
            autoComplete="off"
            value={text}
            onChange={(event) => (onFilterChange ?? setOwn)(event.target.value)}
          />
        </label>
        <span className="ec-muted ec-small" aria-live="polite">
          {shown.length} of {count(competitions.length, 'competition')}
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="ec-muted">No competition matches that search.</p>
      ) : (
        <div className="ec-table-wrap">
          <table className="ec-table ec-table-stack">
            <thead>
              <tr>
                <th>Competition</th>
                <th className="ec-num">Teams</th>
                <th className="ec-num">Played</th>
                <th>Standings</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.id}>
                  <td data-label="Competition">
                    {href ? <a href={href(item.id)}>{competitionLabel(item.name)}</a> : competitionLabel(item.name)}
                  </td>
                  <td data-label="Teams" className="ec-num">
                    {item.teams}
                  </td>
                  <td data-label="Played" className="ec-num">
                    {item.results} of {item.fixtures}
                  </td>
                  <td data-label="Standings">{item.hasLadder ? 'Table' : <span className="ec-muted">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

interface TeamLinks {
  /** The key of the club each team belongs to, by team name, from the competition's file. */
  clubs: Record<string, string>;
  /** Where a club links, when not the host's club route: a past season's pages. */
  clubHref?: (clubKey: string) => string;
  /** Each team's crest, by team name: `ladderCrests` gives them from the competition's
   *  ladder. A team without one shows its initials. */
  crests?: Record<string, string>;
}

/** A team's name, linking to its club's page where it has one. */
function TeamName({ name, clubs, clubHref }: Pick<TeamLinks, 'clubs' | 'clubHref'> & { name: string }) {
  const { Link, routes } = useEligibilityLinks();
  const key = clubs[name];
  return key ? <Link href={(clubHref ?? routes.club)(key)}>{name}</Link> : name;
}

/** A team's crest, or its initials when it has none or the image won't load. Decorative:
 *  the team's name is always beside it. */
function TeamCrest({ name, crests, size = 'small' }: { name: string; crests?: Record<string, string>; size?: 'small' | 'large' }) {
  const [failed, setFailed] = useState(false);
  const src = crests?.[name];
  const className = `ec-crest ec-crest--${size}`;
  return src && !failed ? (
    <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className={`${className} ec-crest--initials`} aria-hidden="true">
      {teamInitials(name)}
    </span>
  );
}

export interface CompetitionStandingsProps extends TeamLinks {
  /** As Rugby Xplorer publishes it, or null when it publishes none. */
  ladder: CompLadder | null;
}

/** A competition's table, one per pool, as Rugby Xplorer publishes it. On a narrow screen
 *  each table scrolls sideways with the team held at the left (`ec-table-sticky`). */
export function CompetitionStandings({ ladder, clubs, clubHref, crests }: CompetitionStandingsProps) {
  const pools = ladderPools(ladder);
  if (pools.length === 0) {
    return (
      <section className="ec-card">
        <p className="ec-muted">Rugby Xplorer publishes no table for this competition. Its results are on the Results tab.</p>
      </section>
    );
  }
  return (
    <section className="ec-card ec-stack">
      {pools.map((pool) => {
        const title = poolTitle(pool, pools.length);
        const columns = ladderColumns(pool);
        return (
          <div key={pool.id} className="ec-stack">
            {title && <h3 style={{ margin: 0 }}>{title}</h3>}
            <div className="ec-table-wrap ec-table-outlined">
              <table className="ec-table ec-table-sticky" aria-label={title ?? 'Standings'}>
                <thead>
                  <tr>
                    <th>Team</th>
                    {columns.map((column) => (
                      <th key={column.field} className="ec-num">
                        <abbr title={column.title}>{column.label}</abbr>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pool.teams.map((team) => (
                    <tr key={team.id || team.name}>
                      <th scope="row">
                        <span className="ec-ladder-team">
                          <span className="ec-muted ec-ladder-position">{team.position}</span>
                          <TeamCrest name={team.name} crests={crests} />
                          <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
                        </span>
                      </th>
                      {columns.map((column) => (
                        <td key={column.field} className={column.field === 'totalMatchPoints' ? 'ec-num ec-strong' : 'ec-num'}>
                          {team[column.field]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <span className="ec-caption ec-muted">
        Rugby Xplorer&apos;s table, under the competition&apos;s own points system. P/W/D/L = played/won/drawn/lost, PF/PA/PD =
        points for/against/difference, BP = bonus points, Pts = competition points.
      </span>
    </section>
  );
}

export interface CompetitionFixturesProps extends TeamLinks {
  /** The fixtures to list, in the order to show them: `splitFixtures` gives results newest
   *  first and fixtures still to play soonest first. */
  fixtures: FeedFixture[];
  /** Results show each side's score and link to the match; fixtures to play, none. */
  kind: 'results' | 'fixtures';
  /** Where a result's match page is, by fixture id. Without it, a result links to the match
   *  in Rugby Xplorer. */
  matchHref?: (fixtureId: string) => string;
}

/** One game on the scoreboard: each side on its own row, crest, name and score, with the
 *  winner's row strong and the loser's muted. */
function ScoreCard({
  fixture,
  results,
  matchHref,
  ...links
}: TeamLinks & { fixture: FeedFixture; results: boolean; matchHref?: (fixtureId: string) => string }) {
  const { Link } = useEligibilityLinks();
  const winner = results ? fixtureWinner(fixture) : null;
  const note = fixtureNote(fixture);
  const row = (which: 'home' | 'away') => {
    const team = which === 'home' ? fixture.homeTeam : fixture.awayTeam;
    const outcome = winner === null ? '' : winner === which ? ' ec-score-row--won' : ' ec-score-row--lost';
    return (
      <div className={`ec-score-row${outcome}`}>
        <TeamCrest name={team.name} crests={links.crests} size="large" />
        <span className="ec-score-team">
          <TeamName name={team.name} clubs={links.clubs} clubHref={links.clubHref} />
        </span>
        {results && <span className="ec-score">{team.score}</span>}
      </div>
    );
  };
  return (
    <li className="ec-score-card">
      {row('home')}
      {row('away')}
      {(note || results) && (
        <div className="ec-score-foot ec-small">
          <span className="ec-muted">{note ?? ''}</span>
          {results &&
            (matchHref ? (
              <Link href={matchHref(fixture.id)}>Match center</Link>
            ) : (
              <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                In Rugby Xplorer
              </a>
            ))}
        </div>
      )}
    </li>
  );
}

/** A competition's results or fixtures as a scoreboard: a card per game, grouped by day,
 *  with a jump link to each day when there are several. Cards wrap into as many columns as
 *  fit, one on a phone. */
export function CompetitionFixtures({ fixtures, kind, matchHref, ...links }: CompetitionFixturesProps) {
  if (fixtures.length === 0) {
    return (
      <section className="ec-card">
        <p className="ec-muted">{kind === 'results' ? 'No results yet.' : 'No fixtures left to play.'}</p>
      </section>
    );
  }
  const results = kind === 'results';
  const days = groupFixturesByDay(fixtures);
  const id = (day: string) => `ec-${kind}-${day}`;
  return (
    <section className="ec-stack" aria-label={results ? 'Results' : 'Fixtures'}>
      {days.length > 1 && (
        <nav className="ec-day-chips" aria-label="Jump to a day">
          {days.map((day) => (
            <a key={day.day} href={`#${id(day.day)}`} className="ec-chip">
              {day.short}
            </a>
          ))}
        </nav>
      )}
      {days.map((day) => (
        <section key={day.day} id={id(day.day)} className="ec-day" aria-labelledby={`${id(day.day)}-title`}>
          <h3 id={`${id(day.day)}-title`} className="ec-day-title">
            {day.label}
            <span className="ec-muted ec-small">
              {[...day.rounds, `${day.fixtures.length} ${day.fixtures.length === 1 ? 'game' : 'games'}`].join(' · ')}
            </span>
          </h3>
          <ul className="ec-scoreboard">
            {day.fixtures.map((fixture) => (
              <ScoreCard key={fixture.id} fixture={fixture} results={results} matchHref={matchHref} {...links} />
            ))}
          </ul>
        </section>
      ))}
      {results && <span className="ec-caption ec-muted">Dates are UTC.</span>}
    </section>
  );
}

export interface ClubCompetitionSummaryProps {
  entries: import('@zmnatz/usa-club-rugby-data').ClubCompetitionEntry[];
  /** Where a competition links, when not the host's competition route. */
  competitionHref?: (id: string) => string;
  /** Where a club links, when not the host's club route. */
  clubHref?: (clubKey: string) => string;
  /** Where a result's match page is, by fixture id. Without it, a result links to Rugby Xplorer. */
  matchHref?: (fixtureId: string) => string;
}

function fixtureDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(+date)) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
}

function CompactFixture({
  fixture,
  teamName,
  results,
  matchHref,
  clubs,
  clubHref,
}: TeamLinks & { fixture: FeedFixture; teamName: string; results: boolean; matchHref?: (id: string) => string }) {
  const { Link } = useEligibilityLinks();
  const side = fixture.homeTeam.name === teamName ? 'home' : 'away';
  const opp = side === 'home' ? fixture.awayTeam : fixture.homeTeam;
  const winner = results ? fixtureWinner(fixture) : null;
  const draw = results && winner === null && fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';
  const outcome = draw ? 'D' : winner === side ? 'W' : winner === null ? '' : 'L';
  const note = fixtureNote(fixture);
  const when = fixture.round || fixtureDate(fixture.dateTime);
  return (
    <li className="ec-compact-result">
      {results ? (
        <span className={`ec-result-mark ec-result-mark--${outcome ? outcome.toLowerCase() : 'none'}`} aria-label={outcome === 'W' ? 'Win' : outcome === 'L' ? 'Loss' : outcome === 'D' ? 'Draw' : 'Result'}>
          {outcome || '–'}
        </span>
      ) : (
        <span className="ec-result-mark ec-result-mark--none" aria-hidden="true">vs</span>
      )}
      {results ? (
        <span className="ec-compact-score">{fixture.homeTeam.score}–{fixture.awayTeam.score}</span>
      ) : (
        <span className="ec-compact-score ec-muted">{when}</span>
      )}
      <span className="ec-compact-opp">
        <TeamName name={opp.name} clubs={clubs} clubHref={clubHref} />
      </span>
      {results && when ? <span className="ec-muted ec-small ec-compact-when">{when}</span> : null}
      {note ? <span className="ec-muted ec-small">{note}</span> : null}
      {results ? (
        matchHref ? (
          <Link href={matchHref(fixture.id)} className="ec-small ec-compact-link">Match</Link>
        ) : (
          <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer" className="ec-small ec-compact-link">Match</a>
        )
      ) : null}
    </li>
  );
}

/** A club's standings and recent games, one section per side/competition, for the top of a team page. */
export function ClubCompetitionSummary({ entries, competitionHref, clubHref, matchHref }: ClubCompetitionSummaryProps) {
  const { Link, routes } = useEligibilityLinks();
  if (entries.length === 0) return null;
  return (
    <section className="ec-card ec-club-comps" aria-label="Standings and recent results">
      <details open>
        <summary className="ec-club-comps-summary">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Competitions</h2>
          <span className="ec-muted ec-small">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>
        </summary>
        <div className="ec-club-comps-grid">
          {entries.map((entry) => {
            const hrefFn = competitionHref ?? routes.competition;
            const href = hrefFn ? hrefFn(entry.competitionId) : undefined;
            const links = { clubs: entry.clubs, clubHref, crests: entry.crests };
            const standing = entry.standing;
            return (
              <section key={`${entry.competitionId}-${entry.teamName}`} className="ec-club-comp">
                <div className="ec-club-comp-head">
                  <div>
                    <p className="ec-muted ec-small" style={{ margin: 0 }}>{entry.sideLabel}</p>
                    <h3 style={{ margin: 0, fontSize: '1rem' }}>
                      {href ? <Link href={href}>{competitionLabel(entry.competitionName)}</Link> : competitionLabel(entry.competitionName)}
                    </h3>
                  </div>
                  {href ? <Link href={href} className="ec-small">Standings</Link> : null}
                </div>

                {standing ? (
                  <p className="ec-club-comp-standing">
                    <strong>{ordinal(standing.rank)}</strong>{standing.pool && standing.pool !== 'pool-default' ? <span className="ec-muted"> in {standing.pool}</span> : null}
                    <span className="ec-muted"> · {standing.totalMatchPoints} pts · {standing.matchesWon}-{standing.matchesLost}-{standing.matchesDrawn}</span>
                    {standing.pointsDifference !== 0 ? <span className="ec-muted"> · PD {standing.pointsDifference > 0 ? '+' : ''}{standing.pointsDifference}</span> : null}
                  </p>
                ) : (
                  <p className="ec-muted ec-small" style={{ margin: 0 }}>No standings table published.</p>
                )}

                {entry.recentResults.length > 0 && (
                  <ul className="ec-compact-results" aria-label="Recent results">
                    {entry.recentResults.map((fixture) => (
                      <CompactFixture key={fixture.id} fixture={fixture} teamName={entry.teamName} results matchHref={matchHref} {...links} />
                    ))}
                  </ul>
                )}

                {entry.upcomingFixtures.length > 0 && (
                  <ul className="ec-compact-results" aria-label="Next fixture">
                    {entry.upcomingFixtures.map((fixture) => (
                      <CompactFixture key={fixture.id} fixture={fixture} teamName={entry.teamName} results={false} matchHref={matchHref} {...links} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </details>
    </section>
  );
}

const ordinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
};
