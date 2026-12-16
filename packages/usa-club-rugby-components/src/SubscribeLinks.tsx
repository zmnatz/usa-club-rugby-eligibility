import { Accordion, AccordionDetails, AccordionSummary, Box, Link as MuiLink, Stack, Typography } from '@mui/material';
import { useEligibilityLinks } from './links.tsx';

// Where to follow a club, a side or a competition: the HTML package's SubscribeLinks, with
// MUI's components.

export interface SubscribeTarget {
  /** What it follows: a club, a side's team name or a competition. */
  name: string;
  /** The RSS feed of results. */
  feedHref: string;
  /** The iCalendar file of fixtures. */
  calendarHref: string;
  /** The same calendar as a `webcal:` link, which opens the calendar app. It needs the page's
   *  origin, so a host that only knows it in the browser leaves it out until then. */
  webcalHref?: string;
}

export interface SubscribeLinksProps {
  /** The club or competition the page is about. */
  target: SubscribeTarget;
  /** A club's sides, each with its own feed. Shown when there is more than one. */
  sides?: SubscribeTarget[];
}

function Row({ target }: { target: SubscribeTarget }) {
  return (
    <Box component="li" sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, alignItems: 'baseline' }}>
      <Typography component="span" sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>
        {target.name}
      </Typography>
      <Stack component="span" direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <MuiLink variant="body2" href={target.feedHref} type="application/rss+xml">
          RSS feed
        </MuiLink>
        <MuiLink variant="body2" href={target.calendarHref} type="text/calendar">
          Calendar file
        </MuiLink>
        {target.webcalHref && (
          <MuiLink variant="body2" href={target.webcalHref}>
            Add to calendar
          </MuiLink>
        )}
      </Stack>
    </Box>
  );
}

/** A collapsed "Subscribe" section: the links, and how fresh they are. */
export function SubscribeLinks({ target, sides = [] }: SubscribeLinksProps) {
  const { Link, routes } = useEligibilityLinks();
  return (
    <Accordion component="section" disableGutters variant="outlined" aria-label="Subscribe">
      <AccordionSummary expandIcon={<Typography color="text.secondary" sx={{ fontSize: '1rem', lineHeight: 1 }}>▾</Typography>}>
        <Typography sx={{ fontWeight: 600 }}>Subscribe</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          <Row target={target} />
          {sides.length > 1 && sides.map((side) => <Row key={side.name} target={side} />)}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Feeds update when the nightly data does, not as a match ends.{' '}
          <MuiLink component={Link} href={routes.methodology()}>
            How the data stays current
          </MuiLink>
          .
        </Typography>
      </AccordionDetails>
    </Accordion>
  );
}
