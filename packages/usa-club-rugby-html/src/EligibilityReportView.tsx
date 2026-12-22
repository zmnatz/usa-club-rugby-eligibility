import { type ReactNode, useState } from 'react';
import {
  buildReport,
  CAUTION_ADVICE,
  type Club,
  divisionLabel,
  filterPlayers,
  type EligibilityBreakdown,
  gapText,
  getColumns,
  hasSharedName,
  isNameWithheld,
  otherSideCount,
  type ParticipationGap,
  type PlayerEligibility,
  type ReportColumn,
  type ReportMeta,
  type ReportSource,
  type SortDirection,
  type SortKey,
  type StatusFilter,
  type StatusFilters,
  sameNamePlayers,
  sharedNames,
  sortPlayers,
  type TransferRecords,
} from '@zmnatz/usa-club-rugby-data';
import { EligibilityStatusChip, WaiverChip } from './EligibilityStatusChip.tsx';
import { useEligibilityLinks } from './links.tsx';
import { FIRST_PLAYER_ID } from './SkipToFirstPlayer.tsx';

/** The columns a visitor can show or hide; the rest are always shown. */
const OPTIONAL_COLUMNS: SortKey[] = ['lastRegistered', 'played', 'sub'];

interface SideTableProps {
  index: number;
  breakdown: EligibilityBreakdown;
  source: ReportSource;
  locked: boolean;
  playerHref?: (playerId: string) => string;
  transfers: TransferRecords;
  status: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  /** Out of sight on a phone, where another side's tab is open. */
  phoneHidden: boolean;
}

function PlayerCell({
  player,
  source,
  showCmsId,
  playerHref,
}: {
  player: PlayerEligibility;
  source: ReportSource;
  showCmsId: boolean;
  playerHref?: (playerId: string) => string;
}) {
  const { Link } = useEligibilityLinks();
  return (
    <>
      {playerHref && !isNameWithheld(player.name) ? (
        <Link className="ec-player ec-row-link" href={playerHref(player.playerId)}>
          {player.name}
        </Link>
      ) : (
        <strong>{player.name}</strong>
      )}
      {source === 'csv' && <div className="ec-caption ec-muted">USA ID {player.playerId}</div>}
      {source === 'record' && showCmsId && <div className="ec-caption ec-muted">CMS ID {player.playerId}</div>}
    </>
  );
}

function cellContent(
  player: PlayerEligibility,
  key: SortKey,
  context: {
    source: ReportSource;
    showCmsId: boolean;
    playerHref?: (playerId: string) => string;
    moved: boolean;
  },
): ReactNode {
  switch (key) {
    case 'name':
      return <PlayerCell player={player} {...context} />;
    case 'lastRegistered':
      return player.lastRegistered;
    case 'played':
      return player.played;
    case 'sub':
      return player.substitute;
    case 'participation':
      return <strong>{player.participation}</strong>;
    case 'status':
      return (
        <span className="ec-row" style={{ gap: 4 }}>
          <EligibilityStatusChip player={player} />
          {context.moved && <WaiverChip />}
        </span>
      );
    case 'reasons':
      return player.reasons.length === 0 ? (
        <span className="ec-muted">{[...player.cautions, ...player.pending].join(' · ') || '—'}</span>
      ) : (
        player.reasons.join(' · ')
      );
    default:
      return otherSideCount(player, key);
  }
}

// An optional column's class hides it. The reasons' keeps their text readable on a narrow
// screen, where the table scrolls sideways.
const columnClass = (column: ReportColumn) =>
  [
    OPTIONAL_COLUMNS.includes(column.key) ? `col-${column.key}` : '',
    column.key === 'reasons' ? 'ec-text-cell' : '',
    column.numeric ? 'ec-num' : '',
  ]
    .filter(Boolean)
    .join(' ') || undefined;

/** A cell's class: its column's, and its place in a phone's row. */
const cellClass = (column: ReportColumn, player: PlayerEligibility) => {
  const place =
    column.key === 'name'
      ? 'ec-list-title'
      : column.key === 'status'
        ? 'ec-list-end'
        : column.key === 'reasons'
          ? [player.reasons, player.cautions, player.pending].every((list) => list.length === 0)
            ? 'ec-list-extra'
            : 'ec-list-note'
          : '';
  return [columnClass(column), place].filter(Boolean).join(' ') || undefined;
};

/** What a phone's row calls a count: the side it is for. */
const cellLabel = (column: ReportColumn, side: string) =>
  column.key === 'participation' ? `Matches: ${side}` : column.key.startsWith('other:') ? column.key.slice('other:'.length) : column.title;

/** One side's players: a status filter, a column chooser that works with CSS alone, and
 *  a table sorted by a column's header. */
function SideTable({
  index,
  breakdown,
  source,
  locked,
  playerHref,
  transfers,
  status: chosen,
  onStatusChange,
  phoneHidden,
}: SideTableProps) {
  const side = breakdown.sides[index];
  const { summary } = side;
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'name', direction: 'asc' });
  // A Locked Season has no warnings to filter by.
  const status = locked && chosen === 'warning' ? 'all' : chosen;
  const players = filterPlayers(sortPlayers(side.players, sort.key, sort.direction), status);
  const count = (filter: StatusFilter) => filterPlayers(side.players, filter).length;
  const sortBy = (key: SortKey) =>
    setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }));
  const otherLabels = breakdown.sides.filter((entry) => entry.teamName !== side.teamName).map((entry) => entry.label);
  const columns = getColumns(otherLabels, source);
  // From the whole side, so the id shows for both of a pair of same-named players.
  const shared = sharedNames(side.players);
  const filters: [StatusFilter, string][] = [
    ['all', 'All'],
    ['eligible', 'Eligible'],
    ...(locked ? [] : [['warning', 'Warning'] as [StatusFilter, string]]),
    ['ineligible', 'Ineligible'],
  ];

  return (
    <section className={`ec-card ec-side${phoneHidden ? ' ec-side--phone-hidden' : ''}`} id={`side-${index}`} aria-labelledby={`side-${index}-title`}>
      <div className="ec-toolbar">
        <h2 id={`side-${index}-title`}>{divisionLabel(side.label, side.teamName, summary)}</h2>
        <div className="ec-controls">
          <fieldset className="ec-segmented">
            <legend className="ec-sr">Eligibility status</legend>
            {filters.map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name={`status-${index}`}
                  value={value}
                  checked={status === value}
                  onChange={() => onStatusChange(value)}
                />
                {label} <span className="ec-count">{count(value)}</span>
              </label>
            ))}
          </fieldset>
          <span
            className={`ec-chip ec-chip--${summary.eligible === summary.total ? 'success' : summary.total === 0 ? 'default' : 'warning'}`}
          >
            {`${summary.eligible} of ${summary.total} eligible${summary.onTrack > 0 ? `, ${summary.onTrack} on track` : ''}${summary.caution > 0 ? `, ${summary.caution} caution` : ''}`}
          </span>
          {/* On a phone the rows have no headers to sort by. */}
          <label className="ec-field ec-inline ec-sort">
            Sort by
            <select
              className="ec-input"
              value={sort.key}
              onChange={(event) => setSort({ key: event.target.value as SortKey, direction: 'asc' })}
            >
              {columns
                .filter((column) => !OPTIONAL_COLUMNS.includes(column.key) && column.key !== 'reasons')
                .map((column) => (
                  <option key={column.key} value={column.key}>
                    {column.title}
                  </option>
                ))}
            </select>
          </label>
          <details className="ec-columns">
            <summary>Columns</summary>
            <div>
              {columns
                .filter((column) => OPTIONAL_COLUMNS.includes(column.key))
                .map((column) => (
                  <label key={column.key}>
                    <input type="checkbox" data-col={column.key} /> {column.title}
                  </label>
                ))}
            </div>
          </details>
        </div>
      </div>
      {side.players.length > 0 && (
        <div className="ec-status-bar" aria-hidden="true">
          {(['eligible', 'warning', 'ineligible'] as const).map((group) => (
            <span key={group} className={`ec-status-bar--${group}`} style={{ flexGrow: count(group) }} />
          ))}
        </div>
      )}
      <div className="ec-table-wrap">
        {/* A table with sortable headers, and on a phone a list: a row per player, their
            name and status first, which opens their page (`ec-table-roster`). */}
        <table className="ec-table ec-table-stack ec-table-list ec-table-roster">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={columnClass(column)}
                  aria-sort={column.key === sort.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  <button type="button" onClick={() => sortBy(column.key)}>
                    {column.title}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((player, row) => (
              <tr
                key={player.playerId}
                // The skip link lands on the first row, whichever that is after a sort.
                id={index === 0 && row === 0 ? FIRST_PLAYER_ID : undefined}
                tabIndex={index === 0 && row === 0 ? -1 : undefined}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column, player)} data-label={cellLabel(column, side.label)}>
                    {cellContent(player, column.key, {
                      source,
                      showCmsId: hasSharedName(player, shared),
                      playerHref,
                      moved: player.playerId in transfers,
                    })}
                  </td>
                ))}
              </tr>
            ))}
            {players.length === 0 && (
              <tr id={index === 0 ? FIRST_PLAYER_ID : undefined} tabIndex={index === 0 ? -1 : undefined}>
                <td colSpan={columns.length} className="ec-center ec-muted">
                  {side.players.length === 0 ? 'No players in this team’s report.' : 'No players match this filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export interface EligibilityReportViewProps {
  source: ReportSource;
  /** Who the report is for, with the sides it covers. */
  club: Pick<Club, 'name' | 'sides'>;
  breakdown: EligibilityBreakdown;
  /** Gaps in the match record, shown as a warning. Empty for a CSV report. */
  gaps?: ParticipationGap[];
  /** Named in the exported report. */
  season?: string;
  /** When the saved record was last updated (ISO, UTC), stamped on the export. A CSV
   *  report has none and is stamped with `now`. */
  recordsUpdated?: string;
  /** Stamps the exported report, and names its file. Defaults to the current time. */
  now?: Date;
  /** Where each player's name links, such as the host's URL for their detail. Without
   *  it, names are plain text. */
  playerHref?: (playerId: string) => string;
  /** A Locked Season: every verdict is final, so there is no Caution to filter by. */
  locked?: boolean;
  /** Players who also played for another club that season, marked Waiver Required. */
  transfers?: TransferRecords;
  /** The status each side's table is filtered to, by side label, for a host that keeps
   *  them, e.g. in the URL. A side left out shows everyone. Without them each table keeps
   *  its own. */
  statusFilters?: StatusFilters;
  onStatusFiltersChange?: (filters: StatusFilters) => void;
  /** On a phone's width, show only the side with this label, for a host with a tab per
   *  side. Every side still shows on a wider screen and in print. */
  phoneSide?: string;
  /** Extra controls beside Export Report. */
  actions?: ReactNode;
}

/** A club's verdicts, however they were worked out: notices, and a table of players for
 *  each side. */
export function EligibilityReportView({
  source,
  club,
  breakdown,
  gaps = [],
  season,
  recordsUpdated,
  now,
  playerHref,
  locked = false,
  transfers = {},
  statusFilters,
  onStatusFiltersChange,
  phoneSide,
  actions,
}: EligibilityReportViewProps) {
  const [ownFilters, setOwnFilters] = useState<StatusFilters>({});
  const filters = statusFilters ?? ownFilters;
  const oneSide = club.sides.length === 1;
  const sameNames = source === 'record' ? sameNamePlayers(breakdown.sides) : [];
  const meta: ReportMeta = { title: club.name, source, season, gaps, recordsUpdated };

  // Written when the button is pressed, so a CSV report is stamped with that time.
  const exportReport = () => {
    const stamp = now ?? new Date();
    const url = URL.createObjectURL(new Blob([buildReport(breakdown, meta, stamp)], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `eligibility-report-${(recordsUpdated ? new Date(recordsUpdated) : stamp).toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="ec-stack">
      {oneSide && (
        <p className="ec-muted ec-small" style={{ margin: 0 }}>
          Only one of this club&apos;s sides is in the data, so it is assessed as a one-side club:
          two qualifying matches, and no other side to compare.
        </p>
      )}

      {gaps.length > 0 && (
        <details className="ec-alert ec-alert--warning">
          <summary>
            {gaps.length === 1 ? '1 match has a gap' : `${gaps.length} matches have gaps`} in the record: some counts may be
            low. Check before relying on a verdict.
          </summary>
          <ul>
            {gaps.map((gap) => (
              <li key={`${gap.fixtureId}-${gap.teamName}`}>{gapText(gap)}</li>
            ))}
          </ul>
        </details>
      )}

      {sameNames.length > 0 && (
        <details className="ec-alert ec-alert--info">
          <summary>Some players share a name, so they are kept separate.</summary>
          If one person has two Rugby Xplorer profiles, their matches stay split until the profiles
          are merged, and each count may be low:
          <ul>
            {sameNames.map(({ name, ids }) => (
              <li key={name}>
                {name}: CMS IDs {ids.join(', ')}
              </li>
            ))}
          </ul>
        </details>
      )}

      {breakdown.ignoredTeamNames.length > 0 && (
        <div className="ec-alert ec-alert--info">
          Ignored rows for team(s) that aren&apos;t one of this club&apos;s NCS sides:{' '}
          {breakdown.ignoredTeamNames.join(', ')}.
        </div>
      )}

      {breakdown.sides.some((entry) => entry.summary.caution > 0) && (
        <details className="ec-alert ec-alert--warning">
          <summary>Caution marks players one upper-side match from losing a side for the rest of the season.</summary>
          {CAUTION_ADVICE}
        </details>
      )}

      <div className={`ec-row ec-spread ec-report-tools${phoneSide === undefined ? '' : ' ec-report-tools--tabbed'}`}>
        {oneSide ? (
          <span />
        ) : (
          <nav className="ec-sidenav" aria-label="Eligibility by division">
            {breakdown.sides.map((entry, index) => (
              <a key={entry.teamName} href={`#side-${index}`}>
                {entry.label} side
              </a>
            ))}
          </nav>
        )}
        <div className="ec-row">
          {actions}
          <button type="button" className="ec-btn" onClick={exportReport}>
            Export Report
          </button>
        </div>
      </div>

      {breakdown.sides.map((entry, index) => (
        <SideTable
          key={entry.teamName}
          index={index}
          breakdown={breakdown}
          source={source}
          locked={locked}
          playerHref={playerHref}
          transfers={transfers}
          status={filters[entry.label] ?? 'all'}
          onStatusChange={(status) => (onStatusFiltersChange ?? setOwnFilters)({ ...filters, [entry.label]: status })}
          phoneHidden={phoneSide !== undefined && phoneSide !== entry.label}
        />
      ))}
    </div>
  );
}
