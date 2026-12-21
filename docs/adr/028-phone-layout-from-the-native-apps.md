# The site's phone layout follows the native apps'

On a phone the site was its desktop pages in one column. A two-side club's page was 22 screens long, with its results and three paragraphs above the first player; tables became stacks of label and value; the sections were in a "Menu" at the top; and players could only be reached through their club. The native apps (ADR 027) had already worked out a better arrangement of the same data, so the site takes it, sized for a standard iPhone (402 points wide) and checked from 320 to 440.

Decisions, so they are not "fixed" later:

- **One set of HTML, arranged by the stylesheet.** Under 600px, `screen` media queries do the rearranging, so every page is still served whole and cached as one file, a wider screen and print still show everything, and nothing depends on guessing the device.
- **It is a website, not an app in a browser.** The arrangement of the data comes from the apps; their navigation doesn't. There is no bar at the foot of the screen, where the browser has its own: Clubs, Competitions, Seasons and More are links in the header at the top, and pages keep their breadcrumbs, as on a wider screen.
- **The search is always in the header, on every page.** Elsewhere it is a plain form that opens the home page's results (`/?q=`), so it works before the page's script loads. On the home page the same box lists clubs and players as it is typed, and the list has no box of its own (`searchBox={false}`), so there is one search, always in the same place.
- **One search for clubs and players, listed on the home page.** The player index is about 270 KB compressed, so the browser loads it only once two letters are typed. The search is in the URL (`?q=`), so Back returns to it. The explanation is below the list, with a link to it at the top.
- **A club's page is tabs on a phone: a roster per side, Results, By round.** It opens on the first side's roster. The apps open on Results, but the site is where people come to check eligibility. The tab and each side's filter are in the URL (`?tab=`, `?status=`). A host of the component packages gets the same with `phoneSide`, `statusFilters` and `onStatusFiltersChange`.
- **Rows, not stacks of labels.** A player, competition or game is a row with its name first and its status or score at the end, and the whole row opens it. So a team's name inside a game's row isn't a link of its own on a phone: the match page links to both clubs.
- **A status filter carries its count,** as the apps' chart and its key do. A bar shows the split. There is no donut: it takes a third of the screen to say the same.
- **A roster row keeps the reason, cut to two lines.** The apps show only name and status. On the web the reason is what a coach is after, and the player's page has it whole.
- **Fewer columns in a ladder on a phone:** played, points for and against, and bonus points are left out so the competition points show without scrolling. Every column is there with the phone on its side.
- **Both team sheets side by side,** where the apps have a tab for each, so a match needs no state for which is open and its events are one short scroll away.
- **What explains the report is folded, what limits it isn't.** How it is counted and where to report a problem are in a closed section after the verdicts. That it is a guide, that registration isn't checked and that some records have gaps stay in view above them.
- **The browser's own controls, not ours.** The "More" menu is a `popover`, folded sections are `<details>`, the notes are a `<dialog>`, filters are radio buttons and tabs are links. None has a script for opening, closing, scrolling or positioning. Where a browser lacks a newer CSS feature, the page still works with plainer placement.
- **No A–Z index on the club list.** The apps have one. On the web it is a custom control beside a search that stays on the screen and does the same job.

The two component packages take the same props (ADR 020). The rows and tabs are the HTML package's styling; the MUI package keeps its tables, under its host's theme.
