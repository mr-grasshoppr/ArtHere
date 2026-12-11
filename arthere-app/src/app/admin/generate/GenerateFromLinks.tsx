"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { draftArtistFromLinks, draftPlaceFromLinks } from "./actions";
import type { ArtistDraft, PlaceDraft } from "@/lib/profile-generator";

export type ApplyReport = { filled: string[]; kept: string[] };

type Props =
  | { kind: "artist"; artistId: string; defaultName: string; startOpen: boolean; onArtistDraft: (d: ArtistDraft, enteredName: string) => ApplyReport }
  | { kind: "place"; placeId: string; getCurrentImages: () => string[]; defaultName: string; startOpen: boolean; onPlaceDraft: (d: PlaceDraft, images: string[], enteredName: string) => ApplyReport };

/**
 * Sits at the top of a profile editor. Reads the links, then hands proposed
 * values to the editor, which fills them into its own (unsaved) form fields —
 * only into fields that are still empty. The admin edits and presses Save.
 */
export default function GenerateFromLinks(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(props.startOpen);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ report: ApplyReport; missing: string[]; sources: { url: string; ok: boolean; error?: string }[]; images: number } | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim();
    setError("");
    setDone(null);
    start(async () => {
      if (props.kind === "artist") {
        const r = await draftArtistFromLinks(props.artistId, fd);
        if (!r.ok) return setError(r.error);
        const report = props.onArtistDraft(r.draft, name);
        setDone({ report, missing: r.missing, sources: r.sources, images: r.imagesImported });
        // Imported photos are saved rows — reload so the image manager shows them.
        if (r.imagesImported) router.refresh();
      } else {
        fd.set("keep", JSON.stringify(props.getCurrentImages()));
        const r = await draftPlaceFromLinks(props.placeId, fd);
        if (!r.ok) return setError(r.error);
        const report = props.onPlaceDraft(r.draft, r.images, name);
        setDone({ report, missing: r.missing, sources: r.sources, images: r.images.length });
      }
    });
  }

  const field = "w-full border border-[#e5e5e5] rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#999]";
  const noun = props.kind === "artist" ? "artist" : "place";

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left bg-white border border-dashed border-[#ccc] rounded-lg px-5 py-3 text-sm text-[#666] hover:border-[#999]">
        ✨ Generate from links — fill empty fields from a website or social page
      </button>
    );
  }

  return (
    <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Generate from links</h2>
          <p className="text-xs text-[#aaa] mt-1">Or skip this and fill everything in yourself below. Only empty fields are filled, nothing is saved until you press Save, and only facts found in the links are used.</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-[#999] hover:text-[#1a1a1a]">Hide</button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <input name="name" required defaultValue={props.defaultName} placeholder={props.kind === "artist" ? "Artist name" : "Place or organization name"} className={field} disabled={pending} />
        <textarea name="links" rows={3} placeholder={"https://theirwebsite.com\nhttps://instagram.com/theirhandle"} className={field} disabled={pending} />
        <textarea name="notes" rows={2} placeholder={`Optional: paste a bio or description if the links won't show it (Instagram often blocks us).`} className={field} disabled={pending} />
        <button type="submit" disabled={pending} className="px-5 py-2.5 bg-[#1a1a1a] text-white text-sm font-medium rounded-full hover:opacity-80 disabled:opacity-40">
          {pending ? "Reading links… (up to a minute)" : `Generate ${noun} content`}
        </button>
      </form>

      {error && <p className="text-sm text-[#a33] bg-[#fff5f5] border border-[#f0c0c0] rounded-lg px-3 py-2">{error}</p>}

      {done && (
        <div className="text-sm space-y-2 bg-[#f6fbf8] border border-[#cfe9db] rounded-lg px-4 py-3">
          <p><span className="font-medium">Filled in:</span> {[...done.report.filled, done.images ? `${done.images} photo${done.images > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "nothing new"}. Review below, then Save.</p>
          {done.report.kept.length > 0 && <p className="text-[#666]"><span className="font-medium">Left as you had them:</span> {done.report.kept.join(" · ")}</p>}
          {done.missing.length > 0 && <p className="text-[#666]"><span className="font-medium">Still needs you:</span> {done.missing.join(" · ")}</p>}
          <details>
            <summary className="cursor-pointer text-[#666]">Sources read ({done.sources.filter((s) => s.ok).length}/{done.sources.length})</summary>
            <ul className="mt-1 space-y-0.5">
              {done.sources.map((s) => (
                <li key={s.url} className={s.ok ? "text-[#444]" : "text-[#a33]"}>{s.ok ? "✓" : "✕"} {s.url}{s.error ? ` — ${s.error}` : ""}</li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
