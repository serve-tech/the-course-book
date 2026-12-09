import { sql } from "drizzle-orm";
import { MemberRole, ProposalConfidence, ProposalStatus } from "@coursebook/domain/curation/types";
import { PhotoSource } from "../domain/course-photo";
import { FriendshipStatus } from "../domain/friendship";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Database schema for coursebook.golf.
 *
 * Rules the schema enforces (see docs/architecture.md, "Schema"):
 * - A play count is COUNT(rounds); there is no stored counter.
 * - A round cannot exist without a membership (composite foreign key).
 * - Personal ranks are positive and unique per user. The uniqueness
 *   constraint is DEFERRABLE so a reorder can renumber a whole list in one
 *   statement; drizzle-kit cannot express deferrability, so that constraint
 *   lives in the custom migration 0002_deferred_rank_unique.sql.
 */

/**
 * Published list types. `world` is Golf Digest's World 100, which leaves
 * out the US (shown as "International"); `global` is GOLF Magazine's Top
 * 100 Courses in the World, which ranks every country together (shown as
 * "World"; decision 2026-09-30).
 */
export const rankingType = pgEnum("ranking_type", [
  "world",
  "usa",
  "usa_public",
  "state",
  "global",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

/** The unique index on `lower(users.username)`; a second member with the same username violates it. */
export const USERNAME_UNIQUE_INDEX = "users_username_lower_idx";

/** One row per Clerk user. Rows are soft-deleted only. */
/** Member role column type; values from `MemberRole` (@coursebook/domain/curation/types). */
export const memberRole = pgEnum("member_role", MemberRole);

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    username: text("username").notNull(),
    displayName: text("display_name").notNull(),
    email: text("email"),
    avatarUrl: text("avatar_url"),
    legacySupabaseId: uuid("legacy_supabase_id"),
    /** Who may curate course photos; admins are set by `pnpm role:set`, never by the API. */
    role: memberRole("role").notNull().default(MemberRole.Member),
    ...timestamps,
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex(USERNAME_UNIQUE_INDEX).on(sql`lower(${table.username})`),
    uniqueIndex("users_legacy_supabase_id_idx").on(table.legacySupabaseId),
  ],
);

/** Friendship status column type; values from `FriendshipStatus` (domain/friendship.ts). */
export const friendshipStatus = pgEnum("friendship_status", FriendshipStatus);

/**
 * One row per pair of members who are friends or have a pending request,
 * in either direction (decision 2026-09-29, friends-only visibility).
 * `requester_id` asked `addressee_id`; `accepted` rows are mutual. The
 * unique index on the unordered pair allows one row per pair, so a request
 * back to someone who asked you is an accept, never a second row.
 */
export const friendships = pgTable(
  "friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requesterId: text("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: friendshipStatus("status").notNull().default(FriendshipStatus.Pending),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("friendships_pair_idx").on(
      sql`least(${table.requesterId}, ${table.addresseeId})`,
      sql`greatest(${table.requesterId}, ${table.addresseeId})`,
    ),
    index("friendships_addressee_idx").on(table.addresseeId),
    check("friendships_not_self", sql`${table.requesterId} <> ${table.addresseeId}`),
  ],
);

/** Shared course catalog: seeded rows plus member-created custom courses. */
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stableId: text("stable_id"),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("USA"),
    logoUrl: text("logo_url"),
    websiteUrl: text("website_url"),
    isCustom: boolean("is_custom").notNull().default(false),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("courses_stable_id_idx").on(table.stableId),
    index("courses_name_key_country_idx").on(table.nameKey, table.country),
  ],
);

/** Published rankings (Golf Digest world/USA/public and state lists). */
export const courseRankings = pgTable(
  "course_rankings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    rankingType: rankingType("ranking_type").notNull(),
    rank: integer("rank").notNull(),
    scopeCode: text("scope_code").notNull(),
    source: text("source").notNull(),
    sourceYear: integer("source_year").notNull(),
    sourceUrl: text("source_url"),
  },
  (table) => [
    uniqueIndex("course_rankings_scope_rank_idx").on(
      table.rankingType,
      table.scopeCode,
      table.rank,
    ),
    uniqueIndex("course_rankings_course_type_idx").on(
      table.courseId,
      table.rankingType,
    ),
    check("course_rankings_rank_positive", sql`${table.rank} > 0`),
    check(
      "course_rankings_scope_code_required",
      sql`length(trim(${table.scopeCode})) > 0`,
    ),
  ],
);

/** A member's personal list entry. Ranks are contiguous 1..N per user. */
export const userCourses = pgTable(
  "user_courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    personalRank: integer("personal_rank").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => [
    unique("user_courses_user_course_unique").on(table.userId, table.courseId),
    index("user_courses_user_rank_idx").on(table.userId, table.personalRank),
    check("user_courses_rank_positive", sql`${table.personalRank} > 0`),
  ],
);

/** One row per round played. Requires a membership for the same user/course. */
export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    courseId: uuid("course_id").notNull(),
    playedAt: date("played_at", { mode: "string" })
      .notNull()
      .default(sql`CURRENT_DATE`),
    score: integer("score"),
    tees: text("tees"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "rounds_membership_fk",
      columns: [table.userId, table.courseId],
      foreignColumns: [userCourses.userId, userCourses.courseId],
    }).onDelete("cascade"),
    index("rounds_user_course_idx").on(table.userId, table.courseId),
    index("rounds_user_played_idx").on(table.userId, table.playedAt),
  ],
);

/**
 * A member's Want to play list, like Letterboxd's watchlist (decision
 * 2026-09-29, social redesign). A course may be on it whether or not the
 * member has played it ("play it again"); logging a round there takes it off.
 * Deleted accounts are tombstones, so their rows are deleted explicitly
 * (`deleteAccountData`); the cascades cover hard deletes.
 */
export const wantToPlay = pgTable(
  "want_to_play",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.courseId] }), index("want_to_play_user_created_idx").on(table.userId, table.createdAt)],
);

export type UserRow = typeof users.$inferSelect;
export type CourseRow = typeof courses.$inferSelect;
export type CourseRankingRow = typeof courseRankings.$inferSelect;
export type UserCourseRow = typeof userCourses.$inferSelect;
export type RoundRow = typeof rounds.$inferSelect;
export type FriendshipRow = typeof friendships.$inferSelect;
export type WantToPlayRow = typeof wantToPlay.$inferSelect;

/** Course photo source column type; values from `PhotoSource` (domain/course-photo.ts). */
export const photoSource = pgEnum("photo_source", PhotoSource);

/**
 * At most one photo per course, chosen by a curator (decision 2026-11-13).
 * Every row carries the credit and license its source requires; the API
 * shows them wherever the photo appears. `url` is where the image is served
 * from: upload.wikimedia.org for Commons photos until R2 (#67).
 */
export const coursePhotos = pgTable("course_photos", {
  courseId: uuid("course_id")
    .primaryKey()
    .references(() => courses.id, { onDelete: "cascade" }),
  source: photoSource("source").notNull(),
  url: text("url").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  credit: text("credit").notNull(),
  license: text("license").notNull(),
  licenseUrl: text("license_url"),
  sourceUrl: text("source_url").notNull(),
  /** The Commons file's page title, e.g. "File:ArcadiaBluffs1011.jpg"; null for other sources. */
  commonsFile: text("commons_file"),
  /** The curator who set it; null once their account is deleted. */
  setBy: text("set_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps,
});

export type CoursePhotoRow = typeof coursePhotos.$inferSelect;

/** Column types for suggested photos; values from `ProposalConfidence` and `ProposalStatus` (curation/types.ts). */
export const proposalConfidence = pgEnum("proposal_confidence", ProposalConfidence);
export const proposalStatus = pgEnum("proposal_status", ProposalStatus);

/**
 * Photos the finder suggests for courses, for a curator to approve or
 * dismiss (decision 2026-12-09). A row keeps the Commons details as they
 * were when it was suggested, so the review screen draws without asking
 * Commons; approving reads the credit and license from Commons again.
 * A file is suggested for a course once, so a dismissed one never returns.
 */
export const coursePhotoProposals = pgTable(
  "course_photo_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    /** The Commons file's page title, e.g. "File:Ocean course 18th green.jpg". */
    commonsFile: text("commons_file").notNull(),
    thumbUrl: text("thumb_url").notNull(),
    url: text("url").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    credit: text("credit").notNull(),
    license: text("license").notNull(),
    licenseUrl: text("license_url"),
    sourceUrl: text("source_url").notNull(),
    description: text("description").notNull(),
    confidence: proposalConfidence("confidence").notNull(),
    reason: text("reason").notNull(),
    caution: text("caution"),
    status: proposalStatus("status").notNull().default(ProposalStatus.Pending),
    /** The curator who approved or dismissed it; null while pending, and once their account is deleted. */
    decidedBy: text("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("course_photo_proposals_course_file_idx").on(table.courseId, table.commonsFile),
    index("course_photo_proposals_status_idx").on(table.status),
  ],
);

export type CoursePhotoProposalRow = typeof coursePhotoProposals.$inferSelect;
