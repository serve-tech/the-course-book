import type { Course } from "@coursebook/domain/catalog/course";
import { MemberRole, type CommonsCandidate, type CoursePhotoOptions, type PhotoOption, type RoledMember } from "@coursebook/domain/curation/types";
import { useState } from "react";
import { Form, Link, useNavigate } from "react-router";
import { cx } from "../../shared/lib/cx";
import { useActionFetcher } from "../../shared/lib/use-action-fetcher";
import { PageHeader } from "../../shared/ui/PageHeader";
import { CourseImage } from "../courses/CourseImage";
import { CreditStyle } from "../courses/credit-style";
import { coursePath } from "../courses/paths";
import { Avatar } from "../social/Avatar";
import { displayName } from "../social/paths";
import { AvatarSize } from "../social/sizes";
import { findList, topListSlug, type TopListRef } from "../top-lists/lists";
import {
  BACK_TO_COURSE,
  CURATION_LISTS,
  curatePath,
  CurationFilter,
  CurationTab,
  filterCourses,
  filterOptionCourses,
  hasOtherPhoto,
  openingFilter,
  openingOptionsFilter,
  optionBadge,
  optionCounts,
  OptionsFilter,
  photoProgress,
  pickerReturn,
  shownOption,
  sourceTitle,
  suggestedTabLabel,
  type CurationEntry,
} from "./curation";
import styles from "./curation.module.css";
import { PhotoPreview } from "./PhotoPreview";

/** Reply shape of the curator screen's action. */
export interface CurationReply {
  ok?: boolean;
  message?: string;
  error?: string;
  /** The course whose photo was set, to return to the list. */
  courseId?: string;
}

/** What the curator screen's loader found; `suggested` is how many courses with suggested photos still need a choice. */
export type CurationView =
  | { role: MemberRole; suggested: number; tab: CurationTab.Curators; members: RoledMember[] }
  | { role: MemberRole; suggested: number; tab: CurationTab.Suggested; courses: CoursePhotoOptions[] }
  | {
      role: MemberRole;
      suggested: number;
      tab: CurationTab.Photos;
      /** The published list being worked through; null for members' rankings. */
      source: TopListRef | null;
      courses: CurationEntry[];
      picking: { course: Course; query: string; candidates: CommonsCandidate[]; searchError: string | null; backToCourse: boolean } | null;
    };

const ACTION = "/curate";

/**
 * The curator screen (decision 2026-11-13): the courses members rank, or a
 * national published list's, with how far their photos have come; a
 * Wikimedia Commons search for one course; the photos the finder suggests,
 * one course at a time with its options side by side (decision 2026-12-09);
 * and, for admins, who curates. Any photo can be previewed on the app's own screens before it is
 * picked. Photos come only from Commons until uploads arrive with R2 (#67).
 *
 * @param view - What the route's loader found.
 * @param notify - Shows the outcome of a change as a toast.
 */
export function CurationPage({ view, notify }: { view: CurationView; notify: (message: string) => void }) {
  const admin = view.role === MemberRole.Admin;
  const progress = view.tab === CurationTab.Photos ? { ...photoProgress(view.courses), label: sourceTitle(view.source) } : null;
  return (
    <section className={styles.page} aria-labelledby="curation-title">
      <PageHeader
        eyebrow="Curate"
        title="Course photos"
        titleId="curation-title"
        lede="Give courses a free-licensed photo from Wikimedia Commons, starting with the ones members rank. Its credit and license come with it."
        aside={
          progress && (
            <div className={styles.progress}>
              <p className={styles.progressLabel}>{progress.label}</p>
              <p className={styles.progressLine}>
                <b>{progress.withPhoto}</b> of {progress.total} courses
              </p>
              <div className={styles.bar} aria-hidden="true">
                <span style={{ width: progress.total ? String((progress.withPhoto / progress.total) * 100) + "%" : "0%" }} />
              </div>
            </div>
          )
        }
      />
      <nav className={styles.tabs} aria-label="Curation">
        <Link to={ACTION} className={styles.tab} aria-current={view.tab === CurationTab.Photos ? "page" : undefined}>
          Photos
        </Link>
        <Link to={ACTION + "?tab=" + CurationTab.Suggested} className={styles.tab} aria-current={view.tab === CurationTab.Suggested ? "page" : undefined}>
          {suggestedTabLabel(view.suggested)}
        </Link>
        {admin && (
          <Link to={ACTION + "?tab=" + CurationTab.Curators} className={styles.tab} aria-current={view.tab === CurationTab.Curators ? "page" : undefined}>
            Curators
          </Link>
        )}
      </nav>
      {view.tab === CurationTab.Curators ? (
        <Curators members={view.members} notify={notify} />
      ) : view.tab === CurationTab.Suggested ? (
        <Suggestions courses={view.courses} notify={notify} />
      ) : view.picking ? (
        <PhotoPicker {...view.picking} source={view.source} notify={notify} />
      ) : (
        <CourseList key={view.source ? topListSlug(view.source) : MEMBERS} courses={view.courses} source={view.source} />
      )}
    </section>
  );
}

/** The picker's value for members' rankings; published lists use their slug. */
const MEMBERS = "members";

/**
 * The courses from members' rankings (most-ranked first) or a published list
 * (in rank order), opening on those still missing a photo.
 */
function CourseList({ courses, source }: { courses: readonly CurationEntry[]; source: TopListRef | null }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState(() => openingFilter(courses));
  const shown = filterCourses(courses, filter);
  const missing = courses.length - photoProgress(courses).withPhoto;
  return (
    <>
      <label className={styles.source}>
        <span>Courses from</span>
        <select
          value={source ? topListSlug(source) : MEMBERS}
          onChange={(event) => {
            void navigate(curatePath({ list: findList(event.target.value, CURATION_LISTS) }));
          }}
        >
          <option value={MEMBERS}>{sourceTitle(null)}</option>
          {CURATION_LISTS.map((list) => (
            <option key={topListSlug(list)} value={topListSlug(list)}>
              {sourceTitle(list)}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.filters} role="group" aria-label="Show">
        <button type="button" className={styles.filter} aria-pressed={filter === CurationFilter.Missing} onClick={() => { setFilter(CurationFilter.Missing); }}>
          Needs a photo ({missing})
        </button>
        <button type="button" className={styles.filter} aria-pressed={filter === CurationFilter.All} onClick={() => { setFilter(CurationFilter.All); }}>
          All ({courses.length})
        </button>
      </div>
      {shown.length === 0 ? (
        <p className={styles.quiet}>Every course here has a photo.</p>
      ) : (
        <ul className={styles.courses} aria-label="Courses">
          {shown.map(({ course, note }) => (
            <li key={course.id}>
              <Link to={curatePath({ list: source, courseId: course.id })} className={styles.course}>
                <CourseImage course={course} credit={CreditStyle.None} className={styles.courseThumb} />
                <span className={styles.courseText}>
                  <span className={styles.courseName}>{course.name}</span>
                  <span className={styles.coursePlace}>{course.location}</span>
                </span>
                <span className={styles.courseMembers}>{note}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** One course: its photo now, and Commons photos to choose from. */
function PhotoPicker({
  course,
  query,
  candidates,
  searchError,
  backToCourse,
  source,
  notify,
}: {
  course: Course;
  query: string;
  candidates: CommonsCandidate[];
  searchError: string | null;
  backToCourse: boolean;
  source: TopListRef | null;
  notify: (message: string) => void;
}) {
  const navigate = useNavigate();
  const back = pickerReturn(course, source, backToCourse);
  const action = useActionFetcher<CurationReply>(ACTION, (reply) => {
    notify(reply.error ?? reply.message ?? "Done");
    if (reply.ok && reply.courseId) void navigate(back.path);
  });
  const pendingFile = action.busy ? action.fetcher.formData?.get("file") : null;
  const [previewing, setPreviewing] = useState<CommonsCandidate | null>(null);

  return (
    <div className={styles.picker}>
      {previewing && (
        <PhotoPreview
          course={course}
          candidate={previewing}
          onClose={() => {
            setPreviewing(null);
          }}
          actions={
            <>
              <button
                type="button"
                className={styles.button}
                disabled={action.busy}
                onClick={() => {
                  action.submit({ intent: "set-photo", courseId: course.id, file: previewing.file });
                }}
              >
                {action.busy ? "Saving…" : "Use this photo"}
              </button>
              <button
                type="button"
                className={cx(styles.button, styles.buttonGhost)}
                onClick={() => {
                  setPreviewing(null);
                }}
              >
                Keep looking
              </button>
            </>
          }
        />
      )}
      <Link to={back.path} className={styles.back}>
        ← {back.label}
      </Link>
      <div className={styles.current}>
        <CourseImage course={course} credit={CreditStyle.Link} className={styles.currentImage} />
        <div className={styles.currentText}>
          <h2 className={styles.heading}>{course.name}</h2>
          <p className={styles.quiet}>{course.location}</p>
          <div className={styles.currentActions}>
            <Link to={coursePath(course.id)} className={cx(styles.button, styles.buttonGhost)}>
              Course page
            </Link>
            {course.photo && (
              <button
                type="button"
                className={cx(styles.button, styles.buttonGhost)}
                disabled={action.busy}
                onClick={() => {
                  action.submit({ intent: "remove-photo", courseId: course.id });
                }}
              >
                Remove photo
              </button>
            )}
          </div>
        </div>
      </div>

      <section className={styles.results} aria-labelledby="commons-heading">
        <h3 id="commons-heading" className={styles.subheading}>
          Photos on Wikimedia Commons
        </h3>
        <Form method="get" action={ACTION} className={styles.search} role="search">
          <input type="hidden" name="course" value={course.id} />
          {source && <input type="hidden" name="from" value={topListSlug(source)} />}
          {backToCourse && <input type="hidden" name="back" value={BACK_TO_COURSE} />}
          <input type="search" name="q" defaultValue={query} aria-label="Search Wikimedia Commons" minLength={2} required />
          <button type="submit" className={styles.button}>
            Search
          </button>
        </Form>
        {searchError ? (
          <p className={styles.error} role="alert">
            {searchError}
          </p>
        ) : candidates.length === 0 ? (
          <p className={styles.quiet}>No usable photos for “{query}”. Try fewer words, or the club's or town's name.</p>
        ) : (
          <ul className={styles.candidates} aria-label="Commons photos">
            {candidates.map((candidate) => {
              const current = course.photo?.sourceUrl === candidate.sourceUrl;
              return (
                <li key={candidate.file} className={styles.candidate}>
                  <img src={candidate.thumbUrl} alt={candidate.description || candidate.file} loading="lazy" />
                  <div className={styles.candidateText}>
                    <p className={styles.candidateCredit}>
                      <a href={candidate.sourceUrl} target="_blank" rel="noreferrer">
                        {candidate.credit}
                      </a>{" "}
                      · {candidate.license}
                    </p>
                    <p className={styles.candidateMeta}>
                      {candidate.width} × {candidate.height}
                      {candidate.description && " · " + candidate.description}
                    </p>
                  </div>
                  <div className={styles.candidateActions}>
                    {!current && (
                      <button
                        type="button"
                        className={cx(styles.button, styles.buttonGhost)}
                        onClick={() => {
                          setPreviewing(candidate);
                        }}
                      >
                        Preview
                      </button>
                    )}
                    <button
                      type="button"
                      className={cx(styles.button, current && styles.buttonGhost)}
                      disabled={current || action.busy}
                      onClick={() => {
                        action.submit({ intent: "set-photo", courseId: course.id, file: candidate.file });
                      }}
                    >
                      {current ? "Current photo" : pendingFile === candidate.file ? "Saving…" : "Use this photo"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * The photos the finder suggests, one card per course: its options side by
 * side to turn between, each with why it was picked and what to check, and
 * a preview on the app's own screens. Using one sets the course's photo;
 * the others stay, so the choice can be changed under Chosen. Dismissing
 * one keeps it from being offered for that course again.
 */
function Suggestions({ courses, notify }: { courses: readonly CoursePhotoOptions[]; notify: (message: string) => void }) {
  const [filter, setFilter] = useState(() => openingOptionsFilter(courses));
  // Courses decided during this look stay put until the filter changes, so the next course never slides under the pointer.
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const [find, setFind] = useState("");
  // The photo each course's card is turned to, by course id; held here so the preview turns with the card.
  const [picked, setPicked] = useState<Readonly<Record<string, string>>>({});
  const [previewCourseId, setPreviewCourseId] = useState<string | null>(null);
  const action = useActionFetcher<CurationReply>(ACTION, (reply) => {
    notify(reply.error ?? reply.message ?? "Done");
    if (reply.ok) setPreviewCourseId(null);
  });
  const busyCourseId = action.busy ? action.fetcher.formData?.get("courseId") : null;
  const busyIntent = action.busy ? action.fetcher.formData?.get("intent") : null;
  const keep = (courseId: string) => {
    setKept((before) => new Set(before).add(courseId));
  };
  const show = (next: OptionsFilter) => {
    setFilter(next);
    setKept(new Set());
  };
  const use = (course: Course, option: PhotoOption) => {
    keep(course.id);
    action.submit({ intent: "set-photo", courseId: course.id, file: option.candidate.file });
  };
  const turnTo = (course: Course, option: PhotoOption) => {
    setPicked((before) => ({ ...before, [course.id]: option.id }));
  };

  if (courses.length === 0)
    return (
      <p className={styles.quiet}>
        No suggested photos are waiting. To add one yourself, open <Link to={ACTION}>Photos</Link> and pick a course.
      </p>
    );
  const counts = optionCounts(courses);
  const shown = filterOptionCourses(courses, filter, kept, find);
  // Looked up on each render, so the preview closes by itself if its course leaves.
  const previewing = courses.find((entry) => entry.course.id === previewCourseId) ?? null;
  const previewOption = previewing && shownOption(previewing.options, picked[previewing.course.id] ?? null);
  return (
    <>
      {previewing && previewOption && (
        <PhotoPreview
          course={previewing.course}
          candidate={previewOption.candidate}
          onClose={() => {
            setPreviewCourseId(null);
          }}
          switcher={
            <OptionSwitcher
              course={previewing.course}
              options={previewing.options}
              shownId={previewOption.id}
              onTurn={(option) => {
                turnTo(previewing.course, option);
              }}
            />
          }
          actions={
            <>
              <UseButton
                option={previewOption}
                disabled={action.busy}
                saving={action.busy}
                onUse={() => {
                  use(previewing.course, previewOption);
                }}
              />
              <button
                type="button"
                className={cx(styles.button, styles.buttonGhost)}
                onClick={() => {
                  setPreviewCourseId(null);
                }}
              >
                Keep looking
              </button>
            </>
          }
        />
      )}
      <p className={styles.quiet}>
        One card per course. Turn between a course's photos, preview one on the course's page and in a list, then use it; nothing changes for members until you
        do. The other photos stay under Chosen, so you can switch later.
      </p>
      <div className={styles.optionsBar}>
        <div className={styles.filters} role="group" aria-label="Show">
          <button type="button" className={styles.filter} aria-pressed={filter === OptionsFilter.Undecided} onClick={() => { show(OptionsFilter.Undecided); }}>
            Needs a choice ({counts.undecided})
          </button>
          <button type="button" className={styles.filter} aria-pressed={filter === OptionsFilter.Chosen} onClick={() => { show(OptionsFilter.Chosen); }}>
            Chosen ({counts.chosen})
          </button>
          <button type="button" className={styles.filter} aria-pressed={filter === OptionsFilter.All} onClick={() => { show(OptionsFilter.All); }}>
            All ({courses.length})
          </button>
        </div>
        <div className={styles.search} role="search">
          <input
            type="search"
            value={find}
            aria-label="Find a course"
            placeholder="Find a course"
            onChange={(event) => {
              setFind(event.target.value);
            }}
          />
        </div>
      </div>
      {shown.length === 0 ? (
        <p className={styles.quiet}>{find.trim() ? "No course here matches “" + find.trim() + "”." : "No courses here."}</p>
      ) : (
        <ul className={cx(styles.candidates, styles.suggestions)} aria-label="Courses with suggested photos">
          {shown.map((entry) => (
            <CourseOptions
              key={entry.course.id}
              entry={entry}
              pickedId={picked[entry.course.id] ?? null}
              disabled={action.busy}
              saving={busyCourseId === entry.course.id && busyIntent === "set-photo"}
              onTurn={(option) => {
                turnTo(entry.course, option);
              }}
              onPreview={() => {
                setPreviewCourseId(entry.course.id);
              }}
              onUse={(option) => {
                use(entry.course, option);
              }}
              onDismiss={(option) => {
                keep(entry.course.id);
                action.submit({ intent: "dismiss-proposal", proposalId: option.id, courseId: entry.course.id });
              }}
            />
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * A course's photos as small tiles to turn between; nothing when there is
 * only one. Drawn on the course's card and again in its preview.
 */
function OptionSwitcher({
  course,
  options,
  shownId,
  onTurn,
}: {
  course: Course;
  options: readonly PhotoOption[];
  shownId: string;
  onTurn: (option: PhotoOption) => void;
}) {
  if (options.length < 2) return null;
  return (
    <div className={styles.optionStrip} role="group" aria-label={"Photos for " + course.name}>
      {options.map((option, index) => (
        <button
          key={option.id}
          type="button"
          className={styles.optionThumb}
          aria-pressed={option.id === shownId}
          aria-label={"Photo " + String(index + 1) + " of " + String(options.length) + (option.current ? ", in use" : "")}
          onClick={() => {
            onTurn(option);
          }}
        >
          <img src={option.candidate.thumbUrl} alt="" loading="lazy" />
          {option.current && <span className={styles.optionInUse}>In use</span>}
        </button>
      ))}
    </div>
  );
}

/** "Use this photo", or a disabled "In use" for the course's photo now. */
function UseButton({ option, disabled, saving, onUse }: { option: PhotoOption; disabled: boolean; saving: boolean; onUse: () => void }) {
  return (
    <button type="button" className={cx(styles.button, option.current && styles.buttonGhost)} disabled={option.current || disabled} onClick={onUse}>
      {option.current ? "In use" : saving ? "Saving…" : "Use this photo"}
    </button>
  );
}

/**
 * One course and the photos kept for it. The card shows one photo at a
 * time: the one the curator turned to, else the one in use, else the surest.
 *
 * @param entry - The course and its options, surest first.
 * @param pickedId - The option the curator turned to, if any.
 * @param disabled - True while any change on the tab is being saved.
 * @param saving - True while this course's photo is being set.
 * @param onTurn - Turns the card to another of the course's photos.
 * @param onPreview - Opens the preview on the photo shown.
 * @param onUse - Makes an option the course's photo.
 * @param onDismiss - Turns an option down.
 */
function CourseOptions({
  entry,
  pickedId,
  disabled,
  saving,
  onTurn,
  onPreview,
  onUse,
  onDismiss,
}: {
  entry: CoursePhotoOptions;
  pickedId: string | null;
  disabled: boolean;
  saving: boolean;
  onTurn: (option: PhotoOption) => void;
  onPreview: () => void;
  onUse: (option: PhotoOption) => void;
  onDismiss: (option: PhotoOption) => void;
}) {
  const { course, options } = entry;
  const option = shownOption(options, pickedId);
  if (!option) return null;
  const { candidate } = option;
  const headingId = "options-" + course.id;
  return (
    <li className={styles.candidate} data-confidence={option.confidence} aria-labelledby={headingId}>
      <img src={candidate.thumbUrl} alt={candidate.description || candidate.file} loading="lazy" />
      <div className={styles.candidateText}>
        <h2 id={headingId} className={styles.suggestionCourse}>
          <Link to={coursePath(course.id)}>{course.name}</Link>
        </h2>
        <p className={styles.coursePlace}>{course.location}</p>
        <OptionSwitcher course={course} options={options} shownId={option.id} onTurn={onTurn} />
        <p className={styles.suggestionWhy}>
          <span className={styles.confidence} data-in-use={option.current || undefined}>
            {optionBadge(option)}
          </span>{" "}
          {option.reason}
        </p>
        {option.caution && <p className={styles.caution}>Check: {option.caution}</p>}
        {hasOtherPhoto(entry) && <p className={styles.caution}>This course's photo now was picked by hand; using this one replaces it.</p>}
        <p className={styles.candidateMeta}>
          <a href={candidate.sourceUrl} target="_blank" rel="noreferrer">
            {candidate.credit}
          </a>{" "}
          · {candidate.license} · {candidate.width} × {candidate.height}
        </p>
      </div>
      <div className={styles.candidateActions}>
        <button type="button" className={cx(styles.button, styles.buttonGhost)} onClick={onPreview}>
          Preview
        </button>
        <UseButton
          option={option}
          disabled={disabled}
          saving={saving}
          onUse={() => {
            onUse(option);
          }}
        />
        {!option.current && (
          <button
            type="button"
            className={cx(styles.button, styles.buttonGhost)}
            disabled={disabled}
            onClick={() => {
              onDismiss(option);
            }}
          >
            Dismiss
          </button>
        )}
      </div>
      <Link to={curatePath({ courseId: course.id })} className={styles.back}>
        Search Commons for more
      </Link>
    </li>
  );
}

/** Every member and their role; admins make members curators and back. */
function Curators({ members, notify }: { members: readonly RoledMember[]; notify: (message: string) => void }) {
  const action = useActionFetcher<CurationReply>(ACTION, (reply) => {
    notify(reply.error ?? reply.message ?? "Done");
  });
  return (
    <ul className={styles.members} aria-label="Members">
      {members.map(({ member, role }) => (
        <li key={member.username} className={styles.memberRow}>
          <Avatar member={member} size={AvatarSize.Small} />
          <span className={styles.courseText}>
            <span className={styles.courseName}>{displayName(member)}</span>
            <span className={styles.coursePlace}>@{member.username}</span>
          </span>
          {role === MemberRole.Admin ? (
            <span className={styles.roleBadge}>Admin</span>
          ) : (
            <button
              type="button"
              className={cx(styles.button, role === MemberRole.Curator && styles.buttonGhost)}
              disabled={action.busy}
              onClick={() => {
                action.submit({ intent: "set-role", username: member.username, role: role === MemberRole.Curator ? MemberRole.Member : MemberRole.Curator });
              }}
            >
              {role === MemberRole.Curator ? "Remove curator" : "Make curator"}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
