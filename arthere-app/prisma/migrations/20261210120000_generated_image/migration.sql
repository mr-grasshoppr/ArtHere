-- Tracks photos imported by "Generate from links" so they can be deleted when
-- replaced until the artist/place approves them by submitting their page.
CREATE TABLE "GeneratedImage" (
    "url" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "GeneratedImage_pkey" PRIMARY KEY ("url")
);

CREATE INDEX "GeneratedImage_ownerType_ownerId_idx" ON "GeneratedImage"("ownerType", "ownerId");
