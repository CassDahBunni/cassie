-- Links filter: gif hosts stay blocked until a guild turns this on.
ALTER TABLE "AutomodFilter" ADD COLUMN IF NOT EXISTS "allowGifs" BOOLEAN NOT NULL DEFAULT false;
