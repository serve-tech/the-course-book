import type { Course } from "../catalog/course";
import type { PublicMember } from "../friends/types";

/**
 * Who may curate course photos (decision 2026-11-13). Every member starts as
 * a member; an admin makes members curators. Admins are set by a command,
 * never through the API, so no request can create one.
 */
export enum MemberRole {
  Member = "member",
  /** Sets and removes course photos. */
  Curator = "curator",
  /** A curator who also grants and removes the curator role. */
  Admin = "admin",
}

/** Whether a role may set and remove course photos. */
export function canCurate(role: MemberRole): boolean {
  return role === MemberRole.Curator || role === MemberRole.Admin;
}

/** A course a curator might give a photo, with how many members rank it. */
export interface CurationCourse {
  course: Course;
  /** Members with the course on their ranking. */
  members: number;
}

/** A free-licensed Wikimedia Commons photo a curator can pick for a course. */
export interface CommonsCandidate {
  /** The file's page title, e.g. "File:ArcadiaBluffs1011.jpg"; what the curator picks. */
  file: string;
  /** A small preview for the results grid. */
  thumbUrl: string;
  /** The image at the width a course's page shows it, to preview the photo in place before picking it. */
  url: string;
  width: number;
  height: number;
  credit: string;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string;
  /** The file's description, as plain text, to tell similar photos apart. */
  description: string;
}

/** How sure the finder is that a suggested photo shows the right course. */
export enum ProposalConfidence {
  /** The file names this course or one of its holes. */
  High = "high",
  /** The right club, but the file does not say which of its courses. */
  Medium = "medium",
  /** The right place but a weak photo: a clubhouse, a gate, a small file. */
  Low = "low",
}

/** What became of a suggested photo. */
export enum ProposalStatus {
  /** Waiting for a curator. */
  Pending = "pending",
  /** A curator made it the course's photo. */
  Approved = "approved",
  /** A curator turned it down. */
  Dismissed = "dismissed",
}

/**
 * A photo the finder suggests for a course, waiting for a curator's yes or
 * no (decision 2026-12-09). The finder narrows Commons to a file or two per
 * course and says why; it never sets a photo itself.
 */
export interface PhotoProposal {
  id: string;
  course: Course;
  candidate: CommonsCandidate;
  confidence: ProposalConfidence;
  /** Why the finder picked this file, e.g. "Named as the 10th hole of the Old Course". */
  reason: string;
  /** What the curator should check first, e.g. "May show the Dunluce course"; null when nothing stands out. */
  caution: string | null;
}

/**
 * One of the photos kept for a course: a file the finder suggested that no
 * curator has dismissed. Options stay after one is chosen, so a curator can
 * switch between them later.
 */
export interface PhotoOption extends Omit<PhotoProposal, "course"> {
  /** Whether this file is the course's photo now. */
  current: boolean;
}

/** A course and the photos kept for it, surest first. */
export interface CoursePhotoOptions {
  course: Course;
  options: PhotoOption[];
}

/** A confidence as the API names it; one this release does not know reads as low. */
export function confidenceFrom(value: string): ProposalConfidence {
  return Object.values(ProposalConfidence).find((confidence) => confidence.valueOf() === value) ?? ProposalConfidence.Low;
}

/** A member and their role, for the admin's Curators list. */
export interface RoledMember {
  member: PublicMember;
  role: MemberRole;
}

/** A role as the API names it; one this release does not know reads as a member. */
export function roleFrom(value: string): MemberRole {
  return Object.values(MemberRole).find((role) => role.valueOf() === value) ?? MemberRole.Member;
}
