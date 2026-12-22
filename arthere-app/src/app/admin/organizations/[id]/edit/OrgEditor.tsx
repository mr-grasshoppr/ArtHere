"use client";

import { PlaceArtistPicker, type ConnectedArtist } from "@/components/PlaceArtistPicker";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import type { PlaceRelationship } from "@prisma/client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateOrganization } from "../../actions";
import OrgVisibilityToggle from "../../OrgVisibilityToggle";
import { FramingButton } from "@/components/FramingButton";
import { PlaceGallerySlots } from "@/components/PlacePhotoSlots";
import { NeighborhoodPicker } from "@/components/NeighborhoodPicker";
import { PlaceLocationsEditor, type LocationRow } from "@/components/PlaceLocationsEditor";
import { focalStyle, PLACE_HERO_OBJECT_POSITION, type Focal } from "@/lib/focal-style";
import { parseNeighborhoodList, joinNeighborhoodList } from "@/lib/neighborhoods";
import type { FramingValue } from "@/components/FramingEditor";
import { resizeImageForUpload } from "@/lib/client-image-resize";
import { LINK_TYPE_OPTIONS, PLACE_DESCRIPTION_MAX_CHARS, PLACE_GROUP_HEADINGS } from "@/lib/artist-options";
import { CharCounter } from "@/components/CharCounter";
import GenerateFromLinks, { type ApplyReport } from "../../../generate/GenerateFromLinks";
import type { PlaceDraft } from "@/lib/profile-generator";
import { isGeneratedUrl } from "@/lib/generated-url";

type Link = { type: string; url: string; label?: string };

type Org = {
  id: string;
  /** Generated photos the org accepted by submitting — kept, never auto-deleted. */
  approvedGenerated: string[];
  name: string;
  neighborhood: string;
  description: string;
  quote: string;
  quoteAttribution: string;
  links: Link[];
  email: string;
  heroImageUrl: string | null;
  thumbnailImageUrl: string | null;
  galleryImages: string[];
  inDirectory: boolean;
  locations: LocationRow[];
  /** Saved addresses that didn't geocode, so have no pin. */
  unresolvedAddresses: string[];
  showOnMap: boolean;
  listedArtists: { name: string; relationship: PlaceRelationship; relationshipLabel: string | null }[];
  connectedArtists: ConnectedArtist[];
};

const GALLERY_MAX = 3;

const inputCls =
  "w-full px-3 py-2 border border-[#e5e5e5] rounded-lg bg-white text-[#1a1a1a] placeholder-[#bbb] focus:outline-none focus:border-[#999] text-sm";
const labelCls = "block text-xs text-[#888] uppercase tracking-wide mb-1.5";
// Same as inputCls minus w-full — a <select> sitting next to a flex-1 input
// (the Links row) can't have both stretch to full width, or the input gets
// squeezed to a sliver. Mirrors AdminProfileEditor's selectCls exactly.
const selectCls =
  "px-3 py-2 border border-[#e5e5e5] rounded-lg bg-white text-[#1a1a1a] focus:outline-none focus:border-[#999] text-sm";

async function uploadBlob(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", await resizeImageForUpload(file));
  form.append("prefix", "places");
  const res = await fetch("/api/admin/upload/blob", { method: "POST", body: form });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Upload failed");
  return (await res.json()).url as string;
}

export default function OrgEditor({
  place,
  neighborhoodOptions,
  initialFocals,
  admins,
}: {
  place: Org;
  neighborhoodOptions: string[];
  initialFocals?: Record<string, Focal>;
  /** Other page admins (can edit too) — shown right under the Page Admin email. */
  admins?: React.ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [focals, setFocals] = useState<Record<string, Focal>>(initialFocals ?? {});
  const styleFor = (url?: string | null, fallback?: string) => focalStyle(url ? focals[url] : undefined, fallback);
  function rememberFocal(url: string, value: FramingValue) {
    setFocals((prev) => ({ ...prev, [url]: value }));
  }

  const [name, setName] = useState(place.name);
  const [neighborhoods, setNeighborhoods] = useState<string[]>(parseNeighborhoodList(place.neighborhood));
  const [description, setDescription] = useState(place.description);
  const [quote, setQuote] = useState(place.quote);
  const [quoteAttribution, setQuoteAttribution] = useState(place.quoteAttribution);
  const [links, setLinks] = useState<Link[]>(place.links.map((l) => ({ type: l.type, url: l.url, label: l.label ?? "" })));
  const [email, setEmail] = useState(place.email);
  const [heroImageUrl, setHeroImageUrl] = useState<string | null>(place.heroImageUrl);
  const [thumbnailImageUrl, setThumbnailImageUrl] = useState<string | null>(place.thumbnailImageUrl);
  const [galleryImages, setGalleryImages] = useState<string[]>(place.galleryImages);
  const [locations, setLocations] = useState<LocationRow[]>(place.locations);
  const [showOnMap, setShowOnMap] = useState(place.showOnMap);
  const [connected, setConnected] = useState<ConnectedArtist[]>(place.connectedArtists);

  // Images the community-card picker can choose from: the hero, every
  // gallery photo, and (deduped) whatever's currently set as the thumbnail —
  // covers an org saved before this picker replaced the old standalone
  // "+ Upload thumbnail" control, whose image may not be the hero or in the
  // gallery.
  const thumbnailChoices = [...new Set(
    [heroImageUrl, ...galleryImages, thumbnailImageUrl].filter((u): u is string => !!u)
  )];

  async function handleHero(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setHeroImageUrl(await uploadBlob(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
    setUploading(false);
    e.target.value = "";
  }

  async function handleGalleryAdd(files: File[]) {
    setUploading(true);
    const urls: string[] = [];
    for (const f of files.slice(0, GALLERY_MAX - galleryImages.length)) {
      try {
        urls.push(await uploadBlob(f));
      } catch {
        /* skip a failed file */
      }
    }
    setGalleryImages((prev) => [...prev, ...urls]);
    setUploading(false);
  }

  async function handleGalleryReplace(url: string, file: File) {
    setUploading(true);
    try {
      const fresh = await uploadBlob(file);
      setGalleryImages((prev) => prev.map((u) => (u === url ? fresh : u)));
    } catch {
      /* keep the old photo if the upload fails */
    }
    setUploading(false);
  }

  // Fills only fields that are still empty with what "Generate from links"
  // found. Nothing is saved until the admin presses Save.
  function applyDraft(d: PlaceDraft, images: string[], enteredName: string): ApplyReport {
    const filled: string[] = [];
    const kept: string[] = [];
    const put = (label: string, had: boolean, has: boolean, set: () => void) => {
      if (!has) return;
      if (had) kept.push(label);
      else {
        set();
        filled.push(label);
      }
    };
    put("Name", !!name.trim() && name !== "New Organization", !!enteredName, () => setName(enteredName));
    put("Description", !!description.trim(), !!d.description, () => setDescription(d.description!));
    put("Quote", !!quote.trim(), !!d.quote, () => { setQuote(d.quote!); setQuoteAttribution(d.quoteAttribution ?? ""); });
    put("Neighborhood", neighborhoods.length > 0, !!d.neighborhood, () => setNeighborhoods(parseNeighborhoodList(d.neighborhood)));
    put("Address", locations.some((l) => l.streetAddress.trim()), d.locations.length > 0, () => setLocations(d.locations));
    const have = new Set(links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "").toLowerCase()));
    const fresh = d.links.filter((l) => !have.has(l.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "").toLowerCase()));
    if (fresh.length) {
      setLinks((prev) => [...prev, ...fresh.map((l) => ({ type: l.type, url: l.url, label: l.label ?? "" }))]);
      filled.push(`${fresh.length} link${fresh.length > 1 ? "s" : ""}`);
    }
    // Photos: hero first if empty, then gallery slots.
    const queue = [...images];
    if (!heroImageUrl && queue.length) setHeroImageUrl(queue.shift()!);
    const room = GALLERY_MAX - galleryImages.length;
    if (room > 0 && queue.length) setGalleryImages((prev) => [...prev, ...queue.slice(0, room)]);
    return { filled, kept };
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setSaved(false);
    startTransition(async () => {
      try {
        await updateOrganization(place.id, {
          name,
          neighborhood: joinNeighborhoodList(neighborhoods) ?? "",
          description,
          quote,
          quoteAttribution,
          links,
          email,
          heroImageUrl,
          thumbnailImageUrl,
          galleryImages,
          locations,
          showOnMap,
        });
        setSaved(true);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  return (
    <div className="space-y-8">
    <GenerateFromLinks
      kind="place"
      placeId={place.id}
      getCurrentImages={() => [heroImageUrl, thumbnailImageUrl, ...galleryImages].filter((u): u is string => !!u)}
      defaultName={place.name === "New Organization" ? "" : place.name}
      startOpen={!place.description}
      onPlaceDraft={applyDraft}
    />
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex items-center gap-2">
        <span className="text-xs text-[#999] uppercase tracking-wide">Directory status</span>
        <OrgVisibilityToggle placeId={place.id} inDirectory={place.inDirectory} />
      </div>

      {/* Hero image */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-3">
        <div>
          <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Hero image</h2>
          <p className="text-xs text-[#aaa] mt-1">Heads the org&rsquo;s own page. Shown at a 21:9 aspect — the framing preview below matches exactly.</p>
        </div>
        <div className="relative w-full aspect-[21/9] rounded-lg overflow-hidden bg-[#f0f0f0]">
          {heroImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={heroImageUrl} alt="" className="w-full h-full object-cover" style={styleFor(heroImageUrl, PLACE_HERO_OBJECT_POSITION)} />
          )}
        </div>
        {[heroImageUrl, ...galleryImages].some((u) => isGeneratedUrl(u) && !place.approvedGenerated.includes(u!)) && (
          <p className="text-xs text-[#a07a00] bg-[#fff8e1] border border-[#f1e2a8] rounded-lg px-3 py-2">
            Some photos here were imported by &ldquo;Generate from links&rdquo; (copies from their own sites). Until the org submits its page, replacing or removing them and saving deletes the imported copies from storage; once it submits they&rsquo;re kept. Check you&rsquo;re happy using them before sharing.
          </p>
        )}
        <div className="flex items-center gap-3">
          <label className="inline-block text-sm text-[#555] border border-[#e5e5e5] rounded-full px-4 py-2 cursor-pointer hover:border-[#999] transition-colors">
            {uploading ? "Uploading…" : heroImageUrl ? "Replace hero image" : "Upload hero image"}
            <input type="file" accept="image/*" onChange={handleHero} className="hidden" />
          </label>
          {heroImageUrl && (
            <FramingButton
              imageUrl={heroImageUrl}
              endpoint="/api/admin/image-focus"
              aspect="21 / 9"
              defaultFraming={{ x: 50, y: 38, scale: 1 }}
              className="text-sm text-[#555] hover:text-[#1a1a1a] transition-colors underline underline-offset-2"
              onSaved={(v) => rememberFocal(heroImageUrl, v)}
            />
          )}
        </div>
      </section>

      {/* Basic info */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-4">
        <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Basic info</h2>
        <div>
          <label className={labelCls}>Name *</label>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Neighborhoods</label>
            <NeighborhoodPicker options={neighborhoodOptions} value={neighborhoods} onChange={setNeighborhoods} />
          </div>
          <div>
            <label className={labelCls}>Page Admin email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@email.com" className={inputCls} />
          </div>
        </div>
        {admins}
        <div>
          <label className={labelCls}>Street address{locations.length > 1 ? "es" : ""}</label>
          <PlaceLocationsEditor
            value={locations}
            onChange={setLocations}
            inputClassName={inputCls}
            unresolved={place.unresolvedAddresses}
          />
          <label className="mt-2 flex items-center gap-2 text-sm text-[#444]">
            <input type="checkbox" checked={showOnMap} onChange={(e) => setShowOnMap(e.target.checked)} />
            Show {locations.length > 1 ? "a pin for each location" : "a pin for this place"} on the city map and its page
          </label>
        </div>
      </section>

      {/* Quote — optional pull quote, e.g. a testimonial */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Quote</h2>
          <p className="text-xs text-[#aaa] mt-1">Optional. Shown as a pull quote above the About text, e.g. a testimonial.</p>
        </div>
        <div>
          <label className={labelCls}>Quote</label>
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={2}
            placeholder="Alone we can do so little; together we can do so much."
            className={`${inputCls} resize-y`}
          />
        </div>
        <div>
          <label className={labelCls}>Attribution</label>
          <input type="text" value={quoteAttribution} onChange={(e) => setQuoteAttribution(e.target.value)} placeholder="First and last name" className={inputCls} />
        </div>
      </section>

      {/* About */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-4">
        <div>
          <label className={labelCls}>About</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} className={`${inputCls} resize-y`} />
          <CharCounter value={description} max={PLACE_DESCRIPTION_MAX_CHARS} className="mt-1" />
        </div>
      </section>

      {/* Links */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-3">
        <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide mb-1">Links</h2>
        {links.map((link, i) => {
          const meta = LINK_TYPE_OPTIONS.find((t) => t.value === link.type) ?? LINK_TYPE_OPTIONS[0];
          return (
            <div key={i} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <select
                  value={link.type}
                  onChange={(e) => setLinks((prev) => prev.map((l, idx) => (idx === i ? { ...l, type: e.target.value } : l)))}
                  className={selectCls}
                >
                  {LINK_TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={link.url}
                  onChange={(e) => setLinks((prev) => prev.map((l, idx) => (idx === i ? { ...l, url: e.target.value } : l)))}
                  placeholder={meta.placeholder}
                  className={`flex-1 ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
                  className="text-[#ccc] hover:text-red-400 text-lg leading-none transition-colors"
                >
                  ×
                </button>
              </div>
              {link.type === "OTHER" && (
                <input
                  type="text"
                  value={link.label ?? ""}
                  onChange={(e) => setLinks((prev) => prev.map((l, idx) => (idx === i ? { ...l, label: e.target.value } : l)))}
                  placeholder="Label, e.g. Etsy shop"
                  className={`${inputCls} text-sm`}
                />
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setLinks((prev) => [...prev, { type: "WEBSITE", url: "" }])}
          className="text-sm text-[#888] border border-dashed border-[#e5e5e5] px-4 py-2 rounded-lg hover:border-[#999] transition-colors"
        >
          + Add link
        </button>
      </section>

      {/* Gallery — capped at 3; tap a photo to adjust its framing, drag to reorder */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-3">
        <div>
          <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Photos ({galleryImages.length}/{GALLERY_MAX})</h2>
          <p className="text-xs text-[#aaa] mt-1">Drag photos to reorder. Use Adjust to choose which part of a photo shows.</p>
        </div>
        <PlaceGallerySlots
          images={galleryImages}
          max={GALLERY_MAX}
          framingEndpoint="/api/admin/image-focus"
          styleFor={styleFor}
          rememberFocal={rememberFocal}
          onReorder={setGalleryImages}
          onRemove={(url) => setGalleryImages((prev) => prev.filter((u) => u !== url))}
          onAdd={handleGalleryAdd}
          onReplace={handleGalleryReplace}
          uploading={uploading}
        />

        {thumbnailChoices.length > 0 && (
          <div className="pt-3 border-t border-[#f0f0f0]">
            <h3 className="text-xs text-[#888] uppercase tracking-wide mb-1">Community directory card</h3>
            <p className="text-xs text-[#aaa] mb-2">Which of these shows on the org&rsquo;s card in the Community directory. Defaults to the hero image if none is chosen.</p>
            <div className="flex flex-wrap gap-2">
              {thumbnailChoices.map((url) => {
                const selected = (thumbnailImageUrl ?? heroImageUrl) === url;
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setThumbnailImageUrl(url === heroImageUrl ? null : url)}
                    title={url === heroImageUrl ? "Hero image (default)" : "Use for the Community card"}
                    className={`relative w-20 aspect-video rounded-md overflow-hidden bg-[#f0f0f0] border-2 transition-colors ${selected ? "border-[#1a1a1a]" : "border-transparent hover:border-[#ccc]"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="w-full h-full object-cover" style={styleFor(url)} />
                    {selected && (
                      <span className="absolute bottom-0.5 right-0.5 bg-[#1a1a1a] text-white text-[0.55rem] px-1 py-0.5 rounded-full">Card</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Artists */}
      <section className="bg-white border border-[#e5e5e5] rounded-lg p-5 space-y-3">
        <h2 className="font-medium text-sm text-[#888] uppercase tracking-wide">Artists</h2>
        <div className="pb-2">
          <p className="text-xs text-[#888] mb-2">Search for an artist who already has an Art Here profile. (Artists not on the site yet can be invited by the place.)</p>
          <PlaceArtistPicker
            placeId={place.id}
            connectedSlugs={connected.map((a) => a.slug)}
            onAdded={(a) => setConnected((prev) => [...prev, a])}
            fieldClassName={inputCls}
          />
          {connected.length > 0 && (
            <ul className="mt-3 space-y-1">
              {connected.map((a) => (
                <li key={a.connectionId} className="flex items-center gap-2 text-sm text-[#444]">
                  <ArtistAvatar url={a.photoUrl} name={a.name} size={28} />
                  <span>{a.name}</span>
                  <span className="text-xs text-[#aaa]">{a.relationshipLabel?.trim() || (a.relationship === "OTHER" ? "" : PLACE_GROUP_HEADINGS[a.relationship])}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = window.prompt(`Title for ${a.name} (e.g. Founder). Leave blank for none.`, a.relationshipLabel ?? "");
                      if (next === null) return;
                      const res = await fetch("/api/place/artist-connections", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: a.connectionId, relationshipLabel: next }),
                      });
                      const data = await res.json().catch(() => ({}));
                      if (res.ok) setConnected((prev) => prev.map((x) => (x.connectionId === a.connectionId ? { ...x, relationshipLabel: data.relationshipLabel } : x)));
                      else alert(data.error || "Couldn't save that title — please try again.");
                    }}
                    className="ml-auto text-xs text-[#bbb] hover:text-[#1a1a1a]"
                  >
                    Edit title
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Remove ${a.name}'s connection to this page?`)) return;
                      const res = await fetch(`/api/place/artist-connections?id=${a.connectionId}`, { method: "DELETE" });
                      if (res.ok) setConnected((prev) => prev.filter((x) => x.connectionId !== a.connectionId));
                      else alert("Couldn't remove that connection — please try again.");
                    }}
                    className="text-xs text-[#bbb] hover:text-red-600"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {error && <p className="text-red-500 text-sm">{error}</p>}
      {saved && <p className="text-green-600 text-sm">Saved successfully.</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isPending || !name.trim()}
          className="px-6 py-2.5 bg-[#1a1a1a] text-white text-sm rounded-full hover:opacity-80 transition-opacity disabled:opacity-40"
        >
          {isPending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
    </div>
  );
}
