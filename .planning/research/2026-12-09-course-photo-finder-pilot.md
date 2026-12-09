# Course photo finder: pilot on 20 courses

**Date:** 2026-12-09
**Status:** Pilot complete; nothing written to the app.

## Question

Can an agent find photos we are allowed to use for the Top 100 World and USA
courses that have none? Locally, 196 of those courses have no photo.

## Method

- Took every 9th course (20 in all) from the World and USA lists that has no
  photo, ordered by rank.
- Searched two sources by club name, and again with the layout name where the
  catalog has one ("Old", "Blue"): Wikimedia Commons, and Openverse (which
  indexes Flickr Creative Commons and others).
- Kept only public domain, CC0, CC BY and CC BY-SA files that are landscape
  and at least 1000 px wide.
- Claude looked at each candidate's thumbnail, title and description in the
  session and judged whether it shows the right course. No API key was used.
  Full-size files were not opened.

## Result

| Outcome | Courses | Which |
|---|---|---|
| Good photo of the course | 5 | Royal County Down, Ballybunion (Old), Royal Troon, Portmarnock, Kiawah Ocean |
| Right place but weak (clubhouse, sign, or 1024 px) | 6 | Royal Birkdale, Mid Ocean, Muirfield Village, Erin Hills, Congressional, Spyglass Hill |
| Nothing correct | 9 | Memphrémagog, Kauri Cliffs, Jack's Point, Royal Portrush (Valley), St Andrews (New), Cabo del Sol, Fishers Island, Old Town, Garden City |

All five good photos are on Commons. Three of the six weak ones (Mid Ocean,
Erin Hills, Spyglass Hill) exist only on Flickr, so they need our own stored
copy (#67, draft PR #82).

## Findings

1. **The search is cheap; the judging is the product.** 17 of 20 courses
   returned licence-clean candidates, but only 11 had one of the right place.
   Six courses returned nothing but wrong places: Old Town Club gave Colorado,
   Manila and Las Vegas; Cabo del Sol gave Arcachon, France.
2. **Sister courses are the dangerous mistake.** Royal Portrush returned
   excellent photos of the Dunluce course, not the Valley course in the
   catalog. Ballybunion offered the Cashen course beside the Old, Kiawah
   offered Cougar Point, Mid Ocean offered Cypress Point. A reviewer who does
   not know the courses would approve these.
3. **Layout is often unknowable.** Photos of Royal County Down, Royal Troon
   and St Andrews rarely say which of the club's courses they show.
4. **Private clubs come back as buildings.** Congressional, Muirfield Village
   and Royal Birkdale have a clubhouse or a gate sign and no fairway.
5. **Tournament photos are of people.** They pass the licence filter and
   should not be course photos.
6. **Flickr files via Openverse are 1024 px.** The original is larger on
   Flickr; fetching it needs Flickr's API or the photo page.

## What this means for the build

- Expect a good photo for roughly a quarter of the remaining courses and
  something usable for about half. The sample is 20, so treat that as rough.
- Every proposal needs a human yes. The agent's job is to cut 16 candidates
  to one or two and to say why, including what it could not confirm.
- A proposal should carry: the candidate, a confidence, a one-line reason,
  and a caution ("may be the Dunluce course").
- Reject by rule before judging: portraits of people, scorecards, logos,
  maps, merchandise.
- Commons-only covers 8 of the 11 found here and needs no new storage.

## Reproducing

The pilot script was a throwaway outside the repository. It queried
`commons.wikimedia.org/w/api.php` (`generator=search`, namespace 6, with
`extmetadata`) and `api.openverse.org/v1/images/` (`license=by,by-sa,cc0,pdm`),
one request about every 1.2 seconds, unauthenticated.
