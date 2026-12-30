-- A blocked ALTER makes every later read wait behind it, so give up early. The next deploy tries again.
SET LOCAL lock_timeout = '2s';--> statement-breakpoint
ALTER TABLE "funding_links" ADD COLUMN "drawing" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "art" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "art_svg" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "drawing" text;