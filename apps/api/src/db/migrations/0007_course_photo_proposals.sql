CREATE TYPE "public"."proposal_confidence" AS ENUM('high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."proposal_status" AS ENUM('pending', 'approved', 'dismissed');--> statement-breakpoint
CREATE TABLE "course_photo_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"commons_file" text NOT NULL,
	"thumb_url" text NOT NULL,
	"url" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"credit" text NOT NULL,
	"license" text NOT NULL,
	"license_url" text,
	"source_url" text NOT NULL,
	"description" text NOT NULL,
	"confidence" "proposal_confidence" NOT NULL,
	"reason" text NOT NULL,
	"caution" text,
	"status" "proposal_status" DEFAULT 'pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course_photo_proposals" ADD CONSTRAINT "course_photo_proposals_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_photo_proposals" ADD CONSTRAINT "course_photo_proposals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "course_photo_proposals_course_file_idx" ON "course_photo_proposals" USING btree ("course_id","commons_file");--> statement-breakpoint
CREATE INDEX "course_photo_proposals_status_idx" ON "course_photo_proposals" USING btree ("status");