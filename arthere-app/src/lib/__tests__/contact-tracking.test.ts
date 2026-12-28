import { expect, it, vi } from "vitest";

const at = new Date("2026-12-28");
vi.mock("@/lib/db", () => ({
  prisma: {
    surveyResponse: { findMany: async () => [{ email: "Both@x.org", createdAt: at, involvementInterests: [], involvementInterestsOther: null, raffleWinnerAt: null, isTest: false }] },
    contactSubmission: { findMany: async () => [] },
    newsletterSignup: {
      findMany: async () => [
        { email: "both@x.org", name: "Bo Lee", source: "contact", note: "Arts, Inc", createdAt: at, isTest: false },
        { email: "new@x.org", name: "Ana", source: "contact", note: null, createdAt: at, isTest: false },
        { email: "fan@x.org", name: null, source: "homepage", note: null, createdAt: at, isTest: false },
      ],
    },
    outreachRecipient: { findMany: async () => [] },
  },
}));

it("lists contacts the admin added, with their note and no invented interest", async () => {
  const { getContacts } = await import("../contact-tracking");
  const by = new Map((await getContacts()).map((c) => [c.email, c]));
  expect(by.get("new@x.org")).toMatchObject({ name: "Ana", sources: ["added by you"], interests: [] });
  expect(by.get("both@x.org")).toMatchObject({ name: "Bo Lee", sources: ["survey", "added by you"] });
  expect(by.get("both@x.org")!.touches[1].message).toBe("Arts, Inc");
  expect(by.get("fan@x.org")).toMatchObject({ sources: ["newsletter"], interests: ["News"] });
});
