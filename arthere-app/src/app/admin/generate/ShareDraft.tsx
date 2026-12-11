"use client";

import { useState } from "react";
import { captureArtistScreenshot } from "../artists/[id]/actions";
import { capturePlaceScreenshot } from "../organizations/actions";

// Same wording already used for place outreach; the link stands in for the
// attached screenshot (which "Capture screenshot" can still produce).
function outreachText(kind: "artist" | "place", url: string) {
  const from = kind === "place" ? "your website" : "your website and social media";
  return `Hi!\n\nHere's your draft Art Here page, pulled together from ${from}:\n${url}\n\nI'll send over an edit link shortly, but you can also just reply here with any notes or tweaks, and I'll take care of them on my end.\nCheers!\n\nMaryanna\n\nPS - Feedback is a gift! If anything on the site feels clunky, confusing, or just a little off, or if you have ideas on what would make this more useful for you, please don't hesitate to let me know.`;
}

/** Share a (saved) draft page for review: link, email copy, screenshot. */
export default function ShareDraft({ kind, id, pageHref }: { kind: "artist" | "place"; id: string; pageHref: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy(label: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1800);
  }
  async function capture() {
    setBusy(true);
    try {
      setShot(await (kind === "artist" ? captureArtistScreenshot(id) : capturePlaceScreenshot(id)));
    } catch {
      setShot("error");
    } finally {
      setBusy(false);
    }
  }
  const url = () => `${window.location.origin}${pageHref}`;
  const btn = "w-full px-3 py-2 text-xs rounded-full border border-[#e0e0e0] bg-white text-[#444] hover:border-[#1a1a1a] transition-colors disabled:opacity-40";

  return (
    <div className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-2">
      <p className="text-xs text-[#999] uppercase tracking-wide">Share for review</p>
      <p className="text-xs text-[#aaa]">Save your edits first. The page stays hidden from listings until you publish it, but anyone with the link can view it.</p>
      <button type="button" className={btn} onClick={() => copy("link", url())}>{copied === "link" ? "Copied!" : "Copy share link"}</button>
      <button type="button" className={btn} onClick={() => copy("email", outreachText(kind, url()))}>{copied === "email" ? "Copied!" : "Copy email draft"}</button>
      <button type="button" className={btn} disabled={busy} onClick={capture}>{busy ? "Capturing…" : "Capture screenshot"}</button>
      {shot && shot !== "error" && (
        <div className="space-y-1">
          <a href={shot} target="_blank" rel="noreferrer" className="text-xs underline">Open screenshot</a>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot} alt="Draft page screenshot" className="w-full border border-[#e5e5e5] rounded" />
        </div>
      )}
      {shot === "error" && <p className="text-xs text-[#a33]">Screenshot failed — capture the page manually.</p>}
    </div>
  );
}
