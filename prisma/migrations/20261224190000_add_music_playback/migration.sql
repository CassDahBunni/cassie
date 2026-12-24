-- CreateTable
CREATE TABLE "MusicGuildConfig" (
    "guildId" TEXT NOT NULL,
    "djRoleId" TEXT,
    "stay247" BOOLEAN NOT NULL DEFAULT false,
    "autoplay" BOOLEAN NOT NULL DEFAULT false,
    "voteSkip" BOOLEAN NOT NULL DEFAULT true,
    "voteSkipPercent" INTEGER NOT NULL DEFAULT 50,
    "defaultVolume" INTEGER NOT NULL DEFAULT 80,
    "maxTrackSeconds" INTEGER,
    "announce" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MusicGuildConfig_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "MusicPlaylist" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "tracks" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MusicPlaylist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MusicHistory" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "webpageUrl" TEXT NOT NULL,
    "duration" INTEGER,
    "playedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MusicHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MusicPlaylist_guildId_ownerId_nameKey_key" ON "MusicPlaylist"("guildId", "ownerId", "nameKey");

-- CreateIndex
CREATE INDEX "MusicPlaylist_guildId_ownerId_idx" ON "MusicPlaylist"("guildId", "ownerId");

-- CreateIndex
CREATE INDEX "MusicHistory_guildId_playedAt_idx" ON "MusicHistory"("guildId", "playedAt");

-- CreateIndex
CREATE INDEX "MusicHistory_userId_playedAt_idx" ON "MusicHistory"("userId", "playedAt");
