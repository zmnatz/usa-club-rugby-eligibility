import Chip from '@mui/material/Chip';
import { type PlayerEligibility, type VerdictStatus, verdictStatus } from '@zmnatz/usa-club-rugby-data';

export interface EligibilityStatusChipProps {
  player: Pick<PlayerEligibility, 'eligible' | 'pending' | 'cautions' | 'doubts'>;
  /** Names the side, e.g. "D1", where more than one verdict is shown. */
  sideLabel?: string;
}

const CHIPS: Record<VerdictStatus, { color: 'error' | 'warning' | 'success'; text: string }> = {
  ineligible: { color: 'error', text: 'INELIGIBLE' },
  doubtful: { color: 'warning', text: 'DOUBTFUL' },
  caution: { color: 'warning', text: 'CAUTION' },
  'on-track': { color: 'warning', text: 'ON TRACK' },
  eligible: { color: 'success', text: 'ELIGIBLE' },
};

/** A verdict as a chip: ineligible, doubtful (possibly ineligible: more upper-side
 *  than lower-side matches, which the remaining fixtures could still close), caution
 *  (one upper-side match from losing the side for the season), on track (still needs
 *  matches) or eligible. */
export function EligibilityStatusChip({ player, sideLabel }: EligibilityStatusChipProps) {
  const { color, text } = CHIPS[verdictStatus(player)];
  return <Chip size="small" color={color} label={sideLabel ? `${sideLabel} ${text}` : text} />;
}

/** Marks a player who also played for another club that season. */
export function WaiverChip() {
  return <Chip size="small" color="warning" variant="outlined" label="Waiver Required" />;
}
