import type { Course } from "@coursebook/domain/catalog/course";
import type { CommonsCandidate } from "@coursebook/domain/curation/types";
import type { ReactNode } from "react";
import { Modal } from "../../shared/ui/Modal";
import { CourseImage } from "../courses/CourseImage";
import pageStyles from "../courses/course-page.module.css";
import { CreditStyle } from "../courses/credit-style";
import { CourseRow } from "../top-lists/CourseRow";
import listStyles from "../top-lists/top-lists.module.css";
import { previewCourse } from "./curation";
import styles from "./curation.module.css";

/**
 * A Commons photo shown on the app's own screens before a curator picks it
 * (decision 2026-12-09): the course page's hero, a list's top-three card and
 * a list row, drawn by the components those screens use, so the crop, the
 * rank badge and the credit sit exactly where members will see them.
 * Nothing is saved until the curator chooses the photo.
 *
 * @param course - The course the photo is for.
 * @param candidate - The Commons photo being tried.
 * @param actions - The buttons under the samples, e.g. "Use this photo".
 * @param switcher - The course's other photos to turn to, shown above the samples; omitted when there is only this one.
 * @param onClose - Closes the preview without changing anything.
 */
export function PhotoPreview({
  course,
  candidate,
  actions,
  switcher = null,
  onClose,
}: {
  course: Course;
  candidate: CommonsCandidate;
  actions: ReactNode;
  switcher?: ReactNode;
  onClose: () => void;
}) {
  const sample = previewCourse(course, candidate);
  return (
    <Modal id="photoPreview" eyebrow="Preview · nothing is saved yet" title={course.name} onClose={onClose} className={styles.previewModal ?? ""} dismissBackdrop>
      <div className={styles.preview}>
        {switcher}
        <section className={styles.previewSample} aria-labelledby="preview-page">
          <h3 id="preview-page" className={styles.subheading}>
            On the course's page
          </h3>
          <CourseImage course={sample} credit={CreditStyle.Link} alt={"Preview of " + course.name} priority className={pageStyles.hero} />
        </section>
        <section className={styles.previewSample} aria-labelledby="preview-lists">
          <h3 id="preview-lists" className={styles.subheading}>
            In a list: a top-three card, then a row
          </h3>
          <ol className={listStyles.list}>
            <CourseRow course={sample} rank={1} current={null} marks={[]} featured />
            <CourseRow course={sample} rank={4} current={null} marks={[]} />
          </ol>
        </section>
        <p className={styles.quiet}>
          {candidate.width} × {candidate.height} · {candidate.credit} · {candidate.license}
        </p>
        <div className={styles.previewActions}>{actions}</div>
      </div>
    </Modal>
  );
}
