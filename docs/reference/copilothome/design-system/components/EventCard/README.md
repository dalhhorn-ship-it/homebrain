# EventCard

A block of time on the family timeline: a pickup, a practice, an appointment. Time in mono on the left; title, child, place and who's driving on the right.

Props: `start`, `end` (24-hour, "15:15"), `title`, `kid` + `kidName`, `place`, `driver` ("Sam drives", "Unassigned"), `level` + `levelLabel` (only when something is wrong: no driver, clash), `now` (the event in progress: beacon border and a Now label).

- An event with no driver is `caution` with the label "No driver" until someone takes it.
- Clashes are `warning` on both cards, and Copilot proposes the fix.
- Cards stack with `space-2` between them; group by morning, afternoon and evening on Today.
