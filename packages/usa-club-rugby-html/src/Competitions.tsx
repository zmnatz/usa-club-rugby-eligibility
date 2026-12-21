import {
  type CompetitionLeaders as Leaders,
  type CompetitionSummary,
  type CompLadder,
  competitionLabel,
  DEFAULT_LEADER_FILTERS,
  type FeedFixture,
  filterCompetitions,
  fixtureNote,
  fixtureWinner,
  groupFixturesByDay,
  ladderColumns,
  ladderPools,
  LEADER_SORTS,
  type LeaderFilters,
  LEADERS_PAGE_SIZE,
  leadersCoverage,
  leaderTeams,
  matchUrl,
  poolTitle,
  showLeaders,
} from '@zmnatz/usa-club-rugby-data';
import { useState } from 'react';
import { Crest } from './Crest.tsx';
import { useEligibilityLinks } from './links.tsx';

// A season's competitions, and one competition's standings, results and fixtures. What they
// show is worked out in the data package (`buildCompetitions`, `ladderColumns`,
// `splitFixtures`), shared with the MUI package's.

export interface CompetitionDirectoryProps {
  competitions: CompetitionSummary[];
  /** Show the directory's own filter box. Off for a host whose search is elsewhere. On by
   *  default. */
  searchBox?: boolean;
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
export function CompetitionDirectory({
  competitions,
  searchBox = true,
  filter,
  onFilterChange,
  competitionHref,
}: CompetitionDirectoryProps) {
  const { routes } = useEligibilityLinks();
  const [own, setOwn] = useState('');
  const text = filter ?? own;
  const href = competitionHref ?? routes.competition;
  const shown = filterCompetitions(competitions, text);

  return (
    <section className="ec-card">
      <div className="ec-row ec-spread" style={{ marginBottom: 16 }}>
        {searchBox && (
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
        )}
        <span className="ec-muted ec-small" aria-live="polite">
          {shown.length} of {count(competitions.length, 'competition')}
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="ec-muted">No competition matches that search.</p>
      ) : (
        <div className="ec-table-wrap">
          <table className="ec-table ec-table-stack ec-table-list">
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
                  <td data-label="Competition" className="ec-list-title">
                    {href ? <a className="ec-row-link" href={href(item.id)}>{competitionLabel(item.name)}</a> : competitionLabel(item.name)}
                  </td>
                  <td data-label="Teams" className="ec-num">
                    {item.teams}
                  </td>
                  <td data-label="Played" className="ec-num">
                    {item.results} of {item.fixtures}
                  </td>
                  <td data-label="Standings" className="ec-list-extra">{item.hasLadder ? 'Table' : <span className="ec-muted">None</span>}</td>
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
                      <th key={column.field} className={column.minor ? 'ec-num ec-minor' : 'ec-num'}>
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
                          <Crest name={team.name} src={crests?.[team.name]} />
                          <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
                        </span>
                      </th>
                      {columns.map((column) => (
                        <td key={column.field} className={column.field === 'totalMatchPoints' ? 'ec-num ec-strong' : column.minor ? 'ec-num ec-minor' : 'ec-num'}>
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
        <span className="ec-narrow"> Turn the phone sideways for every column.</span>
      </span>
    </section>
  );
}

/** Each tally's heading on a phone, where the whole words don't fit. */
const SHORT_TALLIES: Record<LeaderFilters['sort'], string> = { points: 'Pts', tries: 'T', conversions: 'C', penaltyGoals: 'P' };

export interface CompetitionLeadersProps extends TeamLinks {
  /** The competition's scoring leaders, from its published file. */
  leaders: Leaders;
  /** Where a player links, or null for one without a page. Without it, names aren't links. */
  playerHref?: (playerId: string) => string | null;
  /** The ranking, team and length shown, for a host that keeps them, e.g. in the URL.
   *  Without them the table keeps its own, starting from `DEFAULT_LEADER_FILTERS`. */
  filters?: LeaderFilters;
  onFiltersChange?: (filters: LeaderFilters) => void;
}

/** A competition's scoring leaders, ranked by points, tries, conversions or penalty goals,
 *  for every team or one. On a narrow screen the table scrolls sideways with the player held
 *  at the left (`ec-table-sticky`). */
export function CompetitionLeaders({
  leaders,
  playerHref,
  filters,
  onFiltersChange,
  ...links
}: CompetitionLeadersProps) {
  const [own, setOwn] = useState(DEFAULT_LEADER_FILTERS);
  const current = filters ?? own;
  const change = (next: Partial<LeaderFilters>) => (onFiltersChange ?? setOwn)({ ...current, ...next });
  if (leaders.players.length === 0) {
    return (
      <section className="ec-card">
        <p className="ec-muted">No scoring has been credited to a player in this competition yet.</p>
        <span className="ec-caption ec-muted">{leadersCoverage(leaders)}</span>
      </section>
    );
  }
  const { rows, total } = showLeaders(leaders, current);
  const teams = leaderTeams(leaders);
  return (
    <section className="ec-card ec-stack">
      <div className="ec-row ec-spread">
        <label className="ec-field ec-inline">
          Team
          <select className="ec-input" value={current.team} onChange={(event) => change({ team: event.target.value, all: false })}>
            <option value="">All teams</option>
            {teams.map((team) => (
              <option key={team} value={team}>
                {team}
              </option>
            ))}
          </select>
        </label>
        <span className="ec-muted ec-small" aria-live="polite">
          {rows.length < total ? `Top ${rows.length} of ${total} scorers` : `${total} ${total === 1 ? 'scorer' : 'scorers'}`}
        </span>
      </div>
      <div className="ec-table-wrap ec-table-outlined">
        <table className="ec-table ec-table-sticky" aria-label="Scoring leaders">
          <thead>
            <tr>
              <th>Player</th>
              <th className="ec-leader-team-col">Team</th>
              <th className="ec-num">
                <abbr title="Games named in the squad">GP</abbr>
              </th>
              {LEADER_SORTS.map(([key, title]) => (
                <th
                  key={key}
                  className="ec-num"
                  aria-sort={current.sort === key ? 'descending' : undefined}
                >
                  <button type="button" onClick={() => change({ sort: key })}>
                    <span className="ec-wide">{title}</span>
                    <span className="ec-narrow" aria-hidden="true">
                      {SHORT_TALLIES[key]}
                    </span>
                  </button>
                </th>
              ))}
              <th className="ec-num">
                <span className="ec-wide">Drop goals</span>
                <span className="ec-narrow" aria-hidden="true">
                  DG
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ rank, player }) => {
              const href = player.playerId ? playerHref?.(player.playerId) : null;
              return (
                <tr key={`${player.team}|${player.playerId || player.name}`}>
                  <th scope="row">
                    <span className="ec-ladder-team">
                      <span className="ec-muted ec-ladder-position">{rank}</span>
                      <span>
                        {href ? <a href={href}>{player.name}</a> : player.name}
                        {/* On a phone the team goes under the name, so the numbers stay in view. */}
                        <span className="ec-leader-team ec-small ec-muted">{player.team}</span>
                      </span>
                    </span>
                  </th>
                  <td className="ec-leader-team-col">
                    <span className="ec-ladder-team">
                      <Crest name={player.team} src={links.crests?.[player.team]} />
                      <TeamName name={player.team} clubs={links.clubs} clubHref={links.clubHref} />
                    </span>
                  </td>
                  <td className="ec-num">{player.games}</td>
                  {LEADER_SORTS.map(([key]) => (
                    <td key={key} className={current.sort === key ? 'ec-num ec-strong' : 'ec-num'}>
                      {player[key]}
                    </td>
                  ))}
                  <td className="ec-num">{player.dropGoals}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {total > LEADERS_PAGE_SIZE ? (
        <div>
          <button type="button" className="ec-btn" onClick={() => change({ all: !current.all })}>
            {current.all ? `Show the top ${LEADERS_PAGE_SIZE}` : `Show all ${total} scorers`}
          </button>
        </div>
      ) : null}
      <span className="ec-caption ec-muted">
        {leadersCoverage(leaders)} GP counts the games a player was named in the squad, starting or on the bench. Points: try 5,
        conversion 2, penalty goal 3, drop goal 3. A score is credited to the player of that name on the team sheet.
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
  /** Where a fixture's match page is, by fixture id: a result's, or one still to play. Without
   *  it, a result links to the match in Rugby Xplorer and a fixture to play has no link. */
  matchHref?: (fixtureId: string) => string;
}

/** One game on the scoreboard: each side on its own row, crest, name and score, with the
 *  winner's row strong and the loser's muted. On a phone the whole card opens the match
 *  (`ec-row-link`). */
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
        <Crest name={team.name} src={links.crests?.[team.name]} size="large" />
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
      {(note || results || matchHref) && (
        <div className="ec-score-foot ec-small">
          <span className="ec-muted">{note ?? ''}</span>
          {matchHref ? (
            <Link href={matchHref(fixture.id)} className="ec-row-link">Match center</Link>
          ) : (
            results && (
              <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                In Rugby Xplorer
              </a>
            )
          )}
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
  /** Where a fixture's match page is, by fixture id. Without it, a result links to Rugby Xplorer. */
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
      <span className={`ec-result-mark ec-result-mark--${outcome ? outcome.toLowerCase() : 'none'}`} aria-hidden="true">
        {results ? (outcome || '–') : 'vs'}
      </span>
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
      {matchHref ? (
        <Link href={matchHref(fixture.id)} className="ec-small ec-compact-link ec-row-link">Match</Link>
      ) : results ? (
        <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer" className="ec-small ec-compact-link">Match</a>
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
