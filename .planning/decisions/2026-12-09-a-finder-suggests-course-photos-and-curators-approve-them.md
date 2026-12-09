# A finder suggests course photos and curators approve them

**Date:** 2026-12-09
**Status:** Accepted

## Context

About two thirds of the Top 100 World and USA courses have no photo. The
owners asked for an agent that finds usable images, with the review step in
the app for curators and admins, and a way to see a photo in place before
choosing it for everyone. A pilot on 20 courses
([research](../research/2026-12-09-course-photo-finder-pilot.md)) found
licence-clean candidates for 17 but a photo of the right place for only 11,
and several confident wrong matches (a sister course, another club with a
similar name).

## Options Considered

1. **The finder sets photos itself.**
   - Pros: no curator time.
   - Cons: the pilot's wrong matches would have gone live; a wrong photo on
     a famous course is worse than the grass-green stand-in.
2. **The finder suggests; a curator approves in the app.** (chosen)
   - Pros: wrong matches are caught; each suggestion carries its reason and
     what to check; approval reuses `setCoursePhoto`, so credit and licence
     still come from Commons.
   - Cons: a new table and screen; curators must work through a queue.
3. **Run the finder live in the API when a curator opens a course.**
   - Pros: nothing to load.
   - Cons: needs a model API key and spend in production before the value
     is proven; slow on a free instance.

## Decision

- Suggestions are rows in `course_photo_proposals`, loaded by
  `pnpm photos:propose <file.json>` from a committed file of picks. The
  judging happens outside the app (in a Claude session for now; a scripted
  model step can write the same file later), so the API needs no model key.
- Curators review on `/curate?tab=suggested`. Using a suggestion sets the
  photo through the existing path and marks it approved; dismissing keeps
  the file from being suggested for that course again.
- Any Commons photo can be previewed on the app's own components (course
  page hero, top-three card, list row) before it is picked. Nothing is
  saved by a preview.
- Commons only for now. Flickr and other sources wait for our own stored
  copies (#67, PR #82).
- Migration 0007 belongs to this work; the maintainer said on 2026-12-09
  that it ships before PR #81, which must regenerate its migration as 0008.

## Consequences

- PR #81 and draft PR #82 must renumber their migrations after this merges.
- The contract grew: `listPhotoProposals`, `dismissPhotoProposal`,
  `PhotoProposal`, `CommonsCandidate.url`, error `proposal_not_found`.
- Loading suggestions into production is `pnpm photos:propose ... --remote`
  against the production database, a deliberate step for the maintainer.
- Weak photos (a clubhouse, a gate) are suggested at low confidence rather
  than filtered out, so curators decide with the preview.

## Amendment, 2026-12-09: reviewed one course at a time

The first Suggested tab listed one card per photo, surest first, so a
course's second photo sat among other courses' and "Use this photo" could
be clicked twice for one course without noticing. The maintainer asked for
the options to be kept per course and switchable.

- The tab shows one card per course (`GET /v1/curation/photo-options`),
  with the course's photos in a switcher on the card and in the preview.
- A suggestion's status no longer decides whether it is shown: every
  suggestion not dismissed stays as an option, and the one matching the
  course's photo is marked in use. Choosing another switches; a course
  decided during a look stays in place until the filter changes.
- A suggestion used earlier can be dismissed once it is no longer the
  course's photo; picking a dismissed file by hand brings it back.
- No schema change. A photo picked by hand through the Commons search is
  not stored as an option; replacing it loses it. Uploads (R2, #67) will
  need a source on the options table when they arrive.
