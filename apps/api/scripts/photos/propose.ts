import { ProposalConfidence } from "@coursebook/domain/curation/types";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../src/db/client";
import { coursePhotoProposals, courses } from "../../src/db/schema";
import type { CommonsClient } from "../../src/services/commons";

/**
 * Loading suggested course photos into the curators' review queue (decision
 * 2026-12-09). The finder writes a file of picks; this checks each against
 * the catalog and Wikimedia Commons and stores the ones that hold up.
 * Nothing here sets a course's photo: a curator does that.
 */

/** One pick in a suggestions file. */
const suggestionSchema = z.object({
  /** The catalog course, by its exact name and country, and its state when the name is not unique. */
  course: z.object({ name: z.string().trim().min(1), country: z.string().trim().min(1), state: z.string().trim().min(1).optional() }),
  /** The Commons file's page title, starting with "File:". */
  file: z.string().trim().regex(/^File:.+/, "A Commons file page title starts with File:."),
  confidence: z.enum(ProposalConfidence),
  reason: z.string().trim().min(1).max(280),
  caution: z.string().trim().min(1).max(280).nullish(),
});

/** A suggestions file: `{ "suggestions": [...] }`. */
export const suggestionsFileSchema = z.object({ suggestions: z.array(suggestionSchema).min(1) });

export type Suggestion = z.infer<typeof suggestionSchema>;

/** What happened to one suggestion. */
export enum SuggestionOutcome {
  Added = "added",
  /** The same file was already suggested for the course, whatever became of it. */
  AlreadySuggested = "already suggested",
  /** No catalog course has that name and country. */
  CourseNotFound = "course not found",
  /** Several catalog courses share that name and country; add the state. */
  CourseAmbiguous = "course ambiguous",
  /** Commons has no usable photo by that name: missing, too small, or not under a free license. */
  PhotoNotUsable = "photo not usable",
}

export interface SuggestionResult {
  course: string;
  file: string;
  outcome: SuggestionOutcome;
}

/**
 * Read a suggestions file's JSON.
 *
 * Raises:
 *     Error: When the text is not JSON or not a suggestions file, naming
 *         the first field that is wrong.
 */
export function parseSuggestions(text: string): Suggestion[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    throw new Error("The suggestions file is not JSON.", { cause });
  }
  const parsed = suggestionsFileSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error("The suggestions file is not valid at " + (issue?.path.join(".") || "its top level") + ": " + (issue?.message ?? "unknown problem"));
  }
  return parsed.data.suggestions;
}

/**
 * Store each suggestion that names one catalog course and a usable Commons
 * file. The photo's details come from Commons, never from the file. Running
 * the same file twice adds nothing the second time.
 *
 * Args:
 *     db: The database to add to.
 *     commons: Where each file's size, credit and license are read.
 *     suggestions: The finder's picks.
 *
 * Returns:
 *     One result per suggestion, in the order given.
 *
 * Raises:
 *     AppError: 503 `commons_unavailable` when Commons does not answer;
 *         suggestions before it stay stored.
 */
export async function proposePhotos(db: Database, commons: CommonsClient, suggestions: readonly Suggestion[]): Promise<SuggestionResult[]> {
  const results: SuggestionResult[] = [];
  for (const suggestion of suggestions) {
    const { name, country, state } = suggestion.course;
    const done = (outcome: SuggestionOutcome) => results.push({ course: name, file: suggestion.file, outcome });
    const matches = await db
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.name, name), eq(courses.country, country), state ? eq(courses.state, state) : undefined));
    const [course] = matches;
    if (!course) {
      done(SuggestionOutcome.CourseNotFound);
      continue;
    }
    if (matches.length > 1) {
      done(SuggestionOutcome.CourseAmbiguous);
      continue;
    }
    const photo = await commons.file(suggestion.file);
    if (!photo) {
      done(SuggestionOutcome.PhotoNotUsable);
      continue;
    }
    const added = await db
      .insert(coursePhotoProposals)
      .values({
        courseId: course.id,
        commonsFile: photo.file,
        thumbUrl: photo.thumbUrl,
        url: photo.url,
        width: photo.width,
        height: photo.height,
        credit: photo.credit,
        license: photo.license,
        licenseUrl: photo.licenseUrl,
        sourceUrl: photo.sourceUrl,
        description: photo.description,
        confidence: suggestion.confidence,
        reason: suggestion.reason,
        caution: suggestion.caution ?? null,
      })
      .onConflictDoNothing({ target: [coursePhotoProposals.courseId, coursePhotoProposals.commonsFile] })
      .returning({ id: coursePhotoProposals.id });
    done(added.length ? SuggestionOutcome.Added : SuggestionOutcome.AlreadySuggested);
  }
  return results;
}
