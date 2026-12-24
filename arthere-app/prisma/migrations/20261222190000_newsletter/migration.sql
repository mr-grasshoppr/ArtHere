-- AlterTable
ALTER TABLE "NewsletterSignup" ADD COLUMN     "name" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "shareCode" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'homepage';

-- CreateTable
CREATE TABLE "NewsletterCampaign" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slug" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "sentBy" TEXT NOT NULL,

    CONSTRAINT "NewsletterCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsletterRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "sources" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'queued',
    "batchId" TEXT,
    "batchAt" TIMESTAMP(3),
    "resendEmailId" TEXT,
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "shareCode" TEXT NOT NULL,
    "unsubToken" TEXT NOT NULL,

    CONSTRAINT "NewsletterRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "svixId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "resendEmailId" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "subject" TEXT,
    "clickedUrl" TEXT,
    "userAgent" TEXT,
    "detail" TEXT,

    CONSTRAINT "EmailEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailSuppression" (
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,

    CONSTRAINT "EmailSuppression_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "NewsletterShareVisit" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slug" TEXT NOT NULL,
    "shareCode" TEXT NOT NULL,

    CONSTRAINT "NewsletterShareVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterCampaign_slug_key" ON "NewsletterCampaign"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterRecipient_resendEmailId_key" ON "NewsletterRecipient"("resendEmailId");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterRecipient_shareCode_key" ON "NewsletterRecipient"("shareCode");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterRecipient_unsubToken_key" ON "NewsletterRecipient"("unsubToken");

-- CreateIndex
CREATE INDEX "NewsletterRecipient_status_sentAt_idx" ON "NewsletterRecipient"("status", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterRecipient_campaignId_email_key" ON "NewsletterRecipient"("campaignId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "EmailEvent_svixId_key" ON "EmailEvent"("svixId");

-- CreateIndex
CREATE INDEX "EmailEvent_campaignId_eventType_idx" ON "EmailEvent"("campaignId", "eventType");

-- CreateIndex
CREATE INDEX "EmailEvent_recipientEmail_idx" ON "EmailEvent"("recipientEmail");

-- CreateIndex
CREATE INDEX "EmailEvent_resendEmailId_idx" ON "EmailEvent"("resendEmailId");

-- CreateIndex
CREATE INDEX "NewsletterShareVisit_slug_shareCode_idx" ON "NewsletterShareVisit"("slug", "shareCode");

-- AddForeignKey
ALTER TABLE "NewsletterRecipient" ADD CONSTRAINT "NewsletterRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "NewsletterCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

