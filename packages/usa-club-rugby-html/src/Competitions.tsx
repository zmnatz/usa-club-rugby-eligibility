import {
  type CompetitionSummary,
  type CompLadder,
  competitionLabel,
  type FeedFixture,
  filterCompetitions,
  fixtureNote,
  fixtureScore,
  fixtureWinner,
  formatDate,
  ladderColumns,
  ladderPools,
  matchUrl,
  poolTitle,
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
}

/** A team's name, linking to its club's page where it has one. */
function TeamName({ name, clubs, clubHref }: TeamLinks & { name: string }) {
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
export function CompetitionStandings({ ladder, clubs, clubHref }: CompetitionStandingsProps) {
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
                        <span className="ec-muted">{team.position}</span> <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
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
  /** Results show a score linking to the match report; fixtures to play, none. */
  kind: 'results' | 'fixtures';
}

/** A competition's results or fixtures, one row each. On a narrow screen each stacks into a
 *  card, its cells labelled from `data-label` (`ec-table-stack`). */
export function CompetitionFixtures({ fixtures, kind, clubs, clubHref }: CompetitionFixturesProps) {
  if (fixtures.length === 0) {
    return (
      <section className="ec-card">
        <p className="ec-muted">{kind === 'results' ? 'No results yet.' : 'No fixtures left to play.'}</p>
      </section>
    );
  }
  const results = kind === 'results';
  // A note column only when a fixture has one: a forfeit, or a fixture called off.
  const notes = fixtures.some((fixture) => fixtureNote(fixture) !== null);
  return (
    <section className="ec-card">
      <div className="ec-table-wrap">
        <table className="ec-table ec-table-stack" aria-label={results ? 'Results' : 'Fixtures'}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Round</th>
              <th>Home</th>
              {results && <th className="ec-center">Score</th>}
              <th>Away</th>
              {notes && <th>Note</th>}
            </tr>
          </thead>
          <tbody>
            {fixtures.map((fixture) => {
              const winner = results ? fixtureWinner(fixture) : null;
              const side = (which: 'home' | 'away') => {
                const team = which === 'home' ? fixture.homeTeam : fixture.awayTeam;
                return (
                  <td data-label={which === 'home' ? 'Home' : 'Away'} className={winner === which ? 'ec-strong' : undefined}>
                    <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
                  </td>
                );
              };
              return (
                <tr key={fixture.id}>
                  <td data-label="Date">{formatDate(fixture.dateTime)}</td>
                  <td data-label="Round">{fixture.round}</td>
                  {side('home')}
                  {results && (
                    <td data-label="Score" className="ec-center">
                      <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                        {fixtureScore(fixture)}
                      </a>
                    </td>
                  )}
                  {side('away')}
                  {notes && <td data-label="Note">{fixtureNote(fixture) ?? ''}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {results && <span className="ec-caption ec-muted">Each score links to the match in Rugby Xplorer.</span>}
    </section>
  );
}
