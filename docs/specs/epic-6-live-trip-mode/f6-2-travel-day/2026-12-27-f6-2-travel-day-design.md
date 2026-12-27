# F6.2 Travel Day

**Issues**: [#9](https://github.com/Kiriketsuki/tabiki/issues/9), the Today screen, and [#11](https://github.com/Kiriketsuki/tabiki/issues/11), quick changes
**Epic**: 6 - Live Trip Mode
**Date**: 2026-12-27
**Status**: The owner looked at the pictures on 27 December 2026, asked for a small map and changed nothing else.

## Goal

On a travel day, one screen shows what is next, when, where and with which booking. The planner skips a stop, moves it later or adds one in a few taps.

[The states page](2026-12-27-f6-2-travel-day-states.html) shows every state at phone size in both themes. Open it from a checkout of this repository, because it reads the live tokens of the app.

This design replaces F6.2 and F6.3 of the [older design](../2026-04-12-epic-6-live-trip-mode-design.md). It keeps the next stop, the countdown and the three quick changes. It makes the map panel small and still. It drops the manual "Go live" step, photos, live location and the outbox.

## Summary

| Question        | Answer                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| Screen          | One large next stop, with **Open in Maps** below it. Then a small map and the rest of the day |
| Opens by itself | From the day before the trip until the end of the last day. **Plan** and **Trips** leave it   |
| Later           | The next stops move only as far as they must. A fixed stop never moves                        |
| Undo            | One step back. It survives a restart and lasts until the next change                          |
| Viewer          | The same screen with no button that changes the trip                                          |
| Test day        | Only the clock of the Today screen changes. A band shows the test on every screen             |
| Time zone       | The place of the stop decides. The zone of the phone never changes a plan time                |
| New data        | Two optional fields on a stop, one on a destination and one small table                       |

## Words

| Word         | Meaning                                                                 |
| ------------ | ----------------------------------------------------------------------- |
| Next stop    | The stop in the large block                                             |
| Current stop | The stop that runs now. It sits on the line above the next stop         |
| Timed stop   | A stop with a start time. A stop without one is an **any time** stop    |
| Fixed stop   | A timed stop that the app never moves by itself, such as a booked train |
| Test day     | A setting that pretends that now is a moment of a chosen trip           |

## 1. What the phone shows

### Which stop is next

The app sorts the timed stops of today by start time and ignores skipped stops. These rules apply in order:

1. A stop that starts stays large for its first 15 minutes, or for half its length if that is shorter. The label changes to "Now". A late person still needs the address and the code.
2. After that, the stop moves to the line at the top until it ends. That line keeps the booking code. The next timed stop becomes large.
3. If today has no more timed stops, the first any time stop becomes large.
4. If today has no more stops at all, the first stop of the next day with a plan becomes large.

A stop with no end time ends after its duration. With no duration, it ends when the next timed stop starts, or at midnight. If the end time is earlier than the start time, the stop ends on the next day.

### The states

| Moment                     | Large block                                                                      | Example from the sample trip                                |
| -------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 07:00                      | First timed stop, with the time until then                                       | 09:30 Jerónimos Monastery, in 2 h 30 min                    |
| Between two stops          | Next timed stop                                                                  | 13:30 Check in at Sample House Porto, code EXAMPLE3         |
| During a stop              | Next timed stop. The current stop and its code are on the line above             | Now: leave bags. Next: 12:15 lunch                          |
| Late at night              | "Today is done." Then the first stop of tomorrow                                 | Tomorrow, 08:41 Train from Rossio to Sintra                 |
| Day with no plan           | "No plan today." Then the next planned stop and **Add a stop today**             | Tomorrow, 08:30 Check out of Sample House Lisbon            |
| Day before the trip        | "The trip starts tomorrow." Then a flight of tonight, or the first stop          | Tonight, 23:50 Flight to Lisbon, code EXAMPLE1              |
| Last stop of the trip over | "The trip is over." No stop and no buttons, only the link **See the whole trip** | The last flight has no end time, so it stays until midnight |

The sample flight leaves at 23:50 on 9 May, and day 1 is 10 May. No stop holds that departure. So the app also treats a flight booking as a stop if it departs before the first day.

### Missing details

| Missing                        | Screen                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Time                           | "Any time" in place of the clock time. While timed stops remain, the stop waits in the list **Any time today** |
| Address                        | The place name. The app hides the place name if it repeats the name of the stop                                |
| Address, name and coordinates  | "No place saved." and no **Open in Maps**. The planner gets **Add time or place**                              |
| Booking                        | No booking line                                                                                                |
| Code, but the plan says booked | "Booked. No code saved."                                                                                       |

A stop can have more than one booking. The screen shows the first one that nobody cancelled, then "and 1 more". A tap opens the booking.

### Layout

- **Order:** current stop, next stop, **Open in Maps**, quick changes with **Notes**, small map, list, tab bar. The buttons start near the middle of the screen, where a thumb reaches them.
- **Size:** the time is 72 px and the name of the stop is 34 px. Capital letters of the name are about 4 mm high on a 6.1 inch iPhone. This needs two new tokens, `--text-clock` and `--text-stop`.
- **Sun:** all text and both button styles use `--color-ink`. It has a contrast of 13.9 to 1 in light mode and 12.2 to 1 in dark mode.
- **Weaker tokens:** on the page background, `--color-ink-dim` has 6.4 in light mode and 6.6 in dark mode. `--color-accent-primary` has 5.0 and 5.9. That is enough indoors, but this screen uses neither for text, because of the sun.
- **Tap targets:** every button is at least 44 px high and wide. The main buttons are 54 px high.
- **Any stop in the list** opens a sheet with its details, **Open in Maps** and the quick changes.

### Notes

Many planners keep order numbers and hints in the notes of the day, and not in a booking. So the notes are one tap away.

| Topic      | Rule                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| Button     | **Notes**, in the row of the quick changes. It needs no extra height, so the small map keeps its place           |
| Width      | Each button is as wide as its words need. **Add time or place**, **Skip** and **Notes** fit in one row at 360 px |
| Tap        | Opens a sheet with the title "Notes for today" and the full text. The person can select and copy a number        |
| No notes   | No button. Notes that hold only spaces count as no notes                                                         |
| Other days | If today has no more stops, the sheet shows the day of the next stop, such as "Notes for tomorrow"               |
| Viewer     | The same button and sheet. The share design always sends the notes of a day                                      |
| Source     | The text below the header of the day file. The app stores it in `days.body`, so it also opens with no signal     |

The sheet shows plain text and never runs HTML from a trip file.

### The small map

The map shows where the next stop is. It is 130 px high, as wide as the phone, and it sits between the quick changes and the list. The time, the name and the buttons keep their size and their place. Only the list gets less room.

I compared a map above **Open in Maps**, the button on top of the map, and a map below the quick changes. The last one won for three reasons:

- The map appears after the text. Below the buttons, it never moves a button under the thumb.
- On a small phone, the map leaves the first view before the buttons do.
- A button on a map of 130 px covers almost half of it. During a stop, it hid the pin of the next stop.

I also compared 110, 130 and 160 px. At 130 px, the map with two pins still ends above the tab bar. At 160 px, its lower edge goes below the tab bar and the list almost disappears. At 110 px, the pins and their labels get too close.

| Topic         | Rule                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| Next stop     | One large pin in the middle. The map shows about 700 m from side to side                                     |
| During a stop | A second mark, "Now", for the current stop. A dotted line joins them, and a text gives the straight distance |
| Same place    | One pin                                                                                                      |
| Far apart     | If both pins need a zoom below 11, only the next stop shows. The train from Lisbon to Porto is an example    |
| Tap           | Opens the big map of the trip on that stop. **Open in Maps** leaves the app, and this tap does not           |
| Movement      | None. The app sets `interactive: false` in MapLibre, so a swipe on the map scrolls the page                  |
| Credit        | "OpenFreeMap © OpenMapTiles © OpenStreetMap" in the corner. The map in the full plan holds the links         |

**When it appears.** The time and the name never wait for the map. The box has its full height of 130 px from the start, so nothing below it moves. It shows the pins first. In a free moment, the app loads the map code, which is about 270 KB compressed. The picture fades in when it is complete.

**Where it comes from.** If the [saved map area](../../epic-3-interactive-map/f3-1-saved-map-area/2026-12-27-f3-1-saved-map-area-design.md) covers the view, the app draws from it, also with a signal. If not, the app gets the tiles from the network.

**When there is no box.** The screen then shows the list right below the buttons, with no message. This happens in two cases:

- The stop has no coordinates.
- The phone has no signal, and the saved area does not cover the view.

If a tile does not arrive, the box stays and says "The map did not load." The pins and the distance still show. A new signal draws the picture.

If only the next stop is in the saved area, the map shows that stop alone.

**Look.** The map looks like a drawing in ink on paper. It uses the bundled style from the saved map design with colours from `tokens.css`.

- Main streets have a contrast of 8.1 to 1 in light mode and 5.9 to 1 in dark mode. Pins and names use `--color-ink`.
- With two pins, the map hides small streets. Metro tunnels never show.
- Street names have a size of 14 px. They keep away from the pins.
- MapLibre does not read `oklch()` colours. The app converts the tokens to RGB and draws the map again when the theme changes.
- The map needs a font name without a digit, such as `Tabiki Map Semibold`. MapLibre 5.22.0 does not put quotes around `Source Sans 3`. The browser then ignores the font, and the names come out about four times too small.

**Live position** is not part of this version. A later version can add a location button, because the phone asks for permission after that tap.

### Open in Maps

One tap leaves Tabiki and opens the map app of the phone with a pin. The link holds only the place.

| Phone   | With coordinates                                                                                                                                    | With a name or an address only             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| iPhone  | [`https://maps.apple.com/place?coordinate=LAT,LNG&name=NAME`](https://developer.apple.com/documentation/mapkit/unified-map-urls), iOS 18.4 or later | `https://maps.apple.com/search?query=TEXT` |
| Android | [`geo:0,0?q=LAT,LNG(NAME)`](https://developer.android.com/guide/components/intents-common#Maps)                                                     | `geo:0,0?q=TEXT`                           |
| Other   | [`https://www.google.com/maps/search/?api=1&query=LAT,LNG`](https://developers.google.com/maps/documentation/urls/get-started)                      | The same link with the text                |

In flight mode, the map app needs its own offline map. The address stays on the Today screen in every case.

## 2. Open and leave

**Open.** The app opens on Today when all of these are true:

- Now is between the start of the day before the trip and the end of its last day.
- The person opened the app itself and not a link to another page.
- The app starts, or it returns after more than 30 minutes in the background with no open form.

Dates decide, and the `status` field of the trip does not. A past trip in a test can have the status `completed`. If two trips cover today, the app takes the one that started last. The trip that runs comes first. If another trip starts tomorrow, it shows after the end of the last day of the old trip.

**Leave.** **Plan** opens today in the full plan. The **Trips** and **Settings** tabs work as always, and so does the back button of the phone. The app does not pull the person back during the same visit. A visit ends after 30 minutes in the background. A reload before that keeps the page. **Plan** also scrolls to the day of today and opens it.

**Return.** During this period, the tab bar has a **Today** tab. On the Today screen, the plus button adds a stop. If today has no day in the trip, the button keeps its menu. On other screens, it keeps **New trip** and **Import**.

`main.ts` starts the router before the database is ready. So the check for Today runs after the database opens and before the app shows its first screen.

## 3. Quick changes

### Later

**Later** opens a sheet with 30 minutes already chosen. The sheet shows the new times at once, and **Save new times** stores them. That is two taps. For the current stop, the button is **Stay longer**, and only the end time moves.

### The rule for the stops after it

1. The moved stop starts later by the chosen time and keeps its length.
2. The app walks through the later timed stops of the day in order.
3. A gap of up to 30 minutes stays as it is, because it is often the way to the next stop. A longer gap can shrink to 30 minutes.
4. If a stop still fits, it stays, and so do all stops after it. If not, it moves by the smallest time that fits.
5. A fixed stop never moves. If the stops before it no longer fit, the sheet shows a clash.

Any time stops and skipped stops do not take part. Stops that overlap in the plan keep the same overlap.

### Example: day 4 of the sample trip

The tram moves, and the aquarium has a booked time. I ran the rule on the sample files to get these times.

| Stop                       | Plan          | 30 min later  | 1 h later                           | 1 h later, lunch skipped |
| -------------------------- | ------------- | ------------- | ----------------------------------- | ------------------------ |
| Tram ride through Alfama   | 11:00 - 11:40 | 11:30 - 12:10 | 12:00 - 12:40                       | 12:00 - 12:40            |
| Lunch in Alfama            | 12:00 - 13:00 | 12:30 - 13:30 | 13:00 - 14:00                       | Skipped                  |
| Oceanário de Lisboa, fixed | 14:00 - 16:30 | Stays         | Stays. **Clash:** about 30 min late | Stays                    |
| Buy hand-painted tiles     | 17:15 - 18:00 | Stays         | Stays                               | Stays                    |

### Which stops are fixed

- A flight is fixed.
- A stop with the mark `booked`, or with a booking that nobody cancelled, is fixed.
- A stop of the type `stay` is not fixed, because a hotel desk has no exact minute.
- The planner can change this for each stop with a **Fixed time** switch in the stop sheet.

If a train has no booking, it moves like any stop. The sheet then adds "Check the timetable" to its row.

The planner can move a fixed stop with **Later** on that stop. The sheet first says "This time is fixed. Move it only if the booking changed."

### A clash

The sheet names the fixed stop and the delay. It then offers three ways:

- **Skip** the one movable stop that solves the clash. This tap also saves the new times, and one **Undo** takes back both. If no single stop solves it, the sheet does not offer this.
- **Save anyway.** The fixed stop keeps its time, and the plan shows an overlap.
- **Cancel**, or a shorter delay.

A stop cannot move past midnight. The sheet shows "No room today", and the planner skips that stop or picks a shorter delay.

### Time or place

**Add time or place** opens a sheet with a field for each part that the stop lacks. The planner types the place as text, so it also works with no signal.

### After another stop

A long delay often means a new order, such as the tower after lunch. **After another stop** shows the later stops of today. The moved stop starts after the chosen stop, with the gap that was there. The stops that it passes keep their times. The rule above then moves the rest.

### Skip

**Skip** takes one tap and shows no question, because **Undo** is there. The stop stays in the list with a line through it and **Put back** in its sheet. The full plan shows it in the same way. No other stop moves. If the stop has a booking, the message says "Skipped. The booking still stands."

### Add a stop

The plus button opens a sheet with a name, a moment, a length and an optional place. Only the name is required.

| Moment             | Start time                                                             |
| ------------------ | ---------------------------------------------------------------------- |
| **Now**            | Now, rounded up to five minutes                                        |
| **After the tram** | The end of the next stop, plus the gap that was there up to 30 minutes |
| **Any time**       | None                                                                   |

The button for the second moment says **After the next stop**, because a name can be too long. The list of new times starts with the new stop and its time. The stops after it follow the same rule and the same preview. If the planner skips a stop to solve a clash, the new stop keeps that time. With no signal, the planner types the place as text, and the map app searches for it.

### Another window

If another window deletes the stop of an open sheet, the sheet closes. The bar then says "This stop is no longer in the plan."

### The group gets the change

A saved change shows **Publish changes** next to **Undo**. This is the button from the [share design](https://github.com/Kiriketsuki/tabiki/pull/20). With no signal, the app remembers the tap. It publishes when the phone has a signal and the app is open.

## 4. Undo

- **Undo** takes back the last quick change as a whole. That covers the moved stop and all stops that moved with it. It also covers a skipped or added stop.
- The bar with **Undo** stays large for 10 seconds. It then becomes one line at the end of the list: "Last change: tram 30 min later. Undo".
- It lasts until the next quick change or the end of the trip day, also after a restart.
- The app writes the change and its undo record in one database transaction. A crash cannot store half of it.
- Before it restores the stops, the app compares them with the saved change. If someone edited one of them in the plan, the app shows "The plan changed after this. Undo is not possible." It then changes nothing.
- An undo after a publish changes only this phone. **Publish changes** appears again.

## 5. What a viewer sees

A viewer sees the same next stop, current stop, list and **Open in Maps**. Skipped stops keep the line through them, so the group knows about the change.

| Detail        | Viewer                                                                                  |
| ------------- | --------------------------------------------------------------------------------------- |
| Booking code  | The code, or "Booked. Code not shared." if the planner left it out                      |
| Freshness     | "Published 12:40. Checked 12:58." at the bottom, from the share design                  |
| Quick changes | No Later, Skip, plus button, Undo or Publish. The screen does not show disabled buttons |
| Test day      | Yes, on this phone only                                                                 |

The code that stores a quick change also refuses a shared trip. Hidden buttons alone are not enough.

The share design sends a fixed list of fields. That list needs `skipped` and `time_zone`. Without `skipped`, a viewer sees a skipped stop as the next stop.

## 6. The test day

**Settings, Test a travel day** asks for a trip, a day and a time. The time then runs on from there, also after a restart.

- **One clock.** The Today screen, the automatic opening and the mark for today in the plan ask one shared clock. The app stores the distance between the real time and the pretended time.
- **Real time stays elsewhere.** Saved records, the share checks and the map storage keep the real time. A pretended year must not expire a file.
- **Always visible.** A band in reverse colours shows the pretended day and time on every screen. The **Change** button opens a sheet with the day and the time. The sheet also has **Jump to the next stop** and **Stop the test**.
- **Safe for the past trip.** Quick changes work in a test, and they change the real trip. So the app saves all stops of the trip when the test starts. **Stop the test** asks **Put the plan back** or **Keep the changes**. The first one also removes plan edits from the same time.
- **Publishing** still needs its own tap. The band sheet says that a published test change reaches the group.
- **It ends.** The test stops after 24 hours, or on the day before a real trip. The question about the changes waits until the planner answers it.

To replay seven days, the tester picks day 1 and uses **Jump to the next stop**. The day picker moves to day 2.

## 7. Time zones

**The place decides.** "09:30" in the plan is 09:30 on a clock at the stop. The phone gives only the exact moment, and the app converts that moment to the zone of the stop. A phone in flight mode that still uses the time of Singapore shows the right next stop in Lisbon.

The app finds the zone of a stop in this order:

1. `time_zone` on the destination that matches the city of the day
2. the coordinates of the stop
3. the coordinates of the previous stop, then of the next stop on that day
4. the coordinates of the destination that matches the city of the day, then of the first destination
5. the zone of the phone

- [`@photostructure/tz-lookup`](https://github.com/photostructure/tz-lookup) turns coordinates into a zone with no signal. Version 11.8.0 is about 88 KB unpacked and has the CC0 licence. It gives `Europe/Lisbon` for all stops of the sample trip.
- Its own tests report a wrong offset for about 5% of inhabited places, mostly near borders. The `time_zone` field corrects such a place.
- [`@date-fns/tz`](https://www.npmjs.com/package/@date-fns/tz) converts the times. It belongs to `date-fns`, which the app has.
- A flight can end in another zone. The app reads its end time in the zone of the stop after it.
- A flight before the trip has no place in the file, so the app uses the zone of the phone.
- If the phone and the stop differ, the screen shows "Local time is 13:05. Your phone says 20:05."

Today, `TripDetailView.vue:300` takes the date from UTC. In Singapore, it marks the wrong day until 08:00. Step 2 replaces it with the shared clock.

## 8. Data

| Data             | Where                                                         | Meaning                                                    |
| ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| `skipped`        | Optional field of a stop in the `.trkip` file                 | `true` hides the stop from the next stop and from the rule |
| `fixed`          | Optional field of a stop in the `.trkip` file                 | `true` or `false` overrides the rule for fixed stops       |
| `time_zone`      | Optional field of a destination in the `.trkip` file          | A zone name, such as `Europe/Lisbon`                       |
| `plan_snapshots` | New table: trip, kind, label, date, stops before, stops after | One row for undo and one for the test. Never in an export  |
| Test clock       | Local storage of the phone                                    | Trip, pretended start and real start                       |

The first three need no database change, because the app already stores unknown fields in `extra_fields` and exports them. The table takes the next free migration number.

New code lives in `src/domains/today/`. The rules for the next stop and for the moved times are plain functions with no database and no screen. The shared clock is `src/shared/clock.ts`.

## 9. Order of work

Each step is one pull request. Each test comes first and fails first. Steps 1 to 6 finish issue #9 for the planner, and steps 7 to 10 finish issue #11 for the planner.

| Step | Work                                                                                              | Test that proves it                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Link the sample bookings to their stops with `item_ids`, and add a made-up address to both hotels | After the import, the check-in in Porto gives code EXAMPLE3 and an address. Today no sample stop has a linked booking                                                                                                                                                                                                                                                                                                                           |
| 2    | Shared clock and time zones                                                                       | 13:05 in Porto is 20:05 in Singapore. The plan marks the right day at 07:00 in Singapore. A stop with no coordinates gets a zone                                                                                                                                                                                                                                                                                                                |
| 3    | The function that finds the next stop                                                             | One case for each row in section 1. Also the 15 minutes, a stop past midnight, a missing end time and a skipped stop                                                                                                                                                                                                                                                                                                                            |
| 4    | The Today screen, the map links and the code                                                      | With no map, at 390 by 844 px, the next stop and its buttons are visible without a scroll. Each target has 44 px. Each phone type gets its own link. The **Notes** button shows only on a day with notes, and one tap shows the full text                                                                                                                                                                                                       |
| 4b   | The small map, after steps 2 to 4 of the saved map design                                         | The time and the name show while the map code is still blocked. Each part of the screen has the same place before and after the picture appears. A swipe on the map scrolls the page, and a tap opens the big map on that stop. With the network off, the saved area draws the map. With no saved area or no coordinates, the screen has no box. A failed tile keeps the box. Two pins fit in both themes, and the train to Porto shows one pin |
| 5    | Open by itself, the **Today** tab and the ways to leave                                           | The app opens on Today on the day before and on the last day. It does not on the day after. A link to a booking still opens the booking                                                                                                                                                                                                                                                                                                         |
| 6    | The test day, without the saved plan                                                              | A trip from the past shows all seven days. A new record keeps the real date. The band shows after a restart                                                                                                                                                                                                                                                                                                                                     |
| 7    | The function that moves the stops                                                                 | The table in section 3 gives the same times. Also a moved fixed stop, an overlap, midnight and a new order                                                                                                                                                                                                                                                                                                                                      |
| 8    | Store a change, undo it and put a test back                                                       | A failure in the middle leaves every stop as it was. Undo works after a restart. Undo refuses after an edit in the plan                                                                                                                                                                                                                                                                                                                         |
| 9    | **Skip**, **Later** and **Stay longer** on the screen                                             | Two taps move the tram by 30 minutes. The preview shows the clash at 1 hour. Skipped stops stay visible in the plan                                                                                                                                                                                                                                                                                                                             |
| 10   | **Add a stop**                                                                                    | A name and one tap add a stop with no signal. The next stops move by the same rule                                                                                                                                                                                                                                                                                                                                                              |
| 11   | Viewer and publish, after steps 5 and 6 of the share design                                       | A second browser shows the change and no change button. A direct write to a shared trip fails. A publish with no signal goes out later                                                                                                                                                                                                                                                                                                          |
| 12   | Real phones                                                                                       | An iPhone and an Android phone replay seven days in flight mode. A person reads the next stop at 65 cm in the sun. The small map shows for each stop with coordinates. **Open in Maps** opens the map app on both phones                                                                                                                                                                                                                        |

Steps 1, 2 and 7 do not depend on each other. Step 8 needs issue #3, because it writes many stops in one save. Step 4 uses the icons from [pull request 16](https://github.com/Kiriketsuki/tabiki/pull/16).

## Left out

- Live location, and a map that moves on the Today screen
- A move to another day. The full plan does this
- A stop that moves earlier. The full plan does this too
- Travel times from a route service. A later version can use a saved route time in place of the 30 minutes
- Messages to the group, because the design has no push messages

## Decisions for the owner

| Decision                   | Recommended                                                                         | Other option                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1. Gaps in the plan        | Keep up to 30 minutes and use the rest for the delay. Dinner then stays at its time | Move all later stops by the full delay. This is simpler but moves the whole day |
| 2. Fixed stops             | Booked stops and flights, but no hotels. A switch changes each stop                 | The planner marks every fixed stop by hand                                      |
| 3. Opens by itself         | From the day before the trip, and again after 30 minutes away                       | Only on trip days and only at a fresh start                                     |
| 4. The group gets a change | The planner taps **Publish changes**                                                | The app publishes each quick change by itself. A mistake then reaches the group |
| 5. Changes during a test   | The app saves the plan first and offers to put it back                              | Block quick changes in a test. The beta test then cannot check them             |
