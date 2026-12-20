# Native app fixtures

`presentation.json` is what the iOS app (`ClubRugbyKit/Presentation.swift`) and the Android
app (`clubrugby.core.Presentation`) must both answer for the shared layout decisions: names,
titles, groupings, filters and table columns. Each app's tests read it, so the two cannot
drift apart. The expected values are written by hand from the site's behavior, not
generated from either implementation. Add a case here first when a layout rule changes,
then make both apps pass.

Dates are UTC; the tests pin the time zone to UTC.
