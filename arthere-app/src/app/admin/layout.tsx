import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminSession } from "@/lib/admin";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await getAdminSession())) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#1a1a1a]" style={{ colorScheme: "light" }}>
      <header className="bg-white border-b border-[#e5e5e5] px-6 py-4 flex items-center gap-8">
        <Link href="/admin" className="font-medium text-[#1a1a1a]">
          Art Here Admin
        </Link>
        <nav className="flex gap-6 text-sm text-[#666]">
          <Link href="/admin" className="hover:text-[#1a1a1a] transition-colors">
            Overview
          </Link>
          <Link href="/admin/survey" className="hover:text-[#1a1a1a] transition-colors">
            Survey
          </Link>
          <Link href="/admin/artists" className="hover:text-[#1a1a1a] transition-colors">
            Artists
          </Link>
          <Link href="/admin/artwork-review" className="hover:text-[#1a1a1a] transition-colors">
            Artwork Review
          </Link>
          <Link href="/admin/organizations" className="hover:text-[#1a1a1a] transition-colors">
            Organizations
          </Link>
          <Link href="/admin/events" className="hover:text-[#1a1a1a] transition-colors">
            Events
          </Link>
          <Link href="/admin/contacts" className="hover:text-[#1a1a1a] transition-colors">
            Contacts
          </Link>
          <Link href="/admin/contact-tracking" className="hover:text-[#1a1a1a] transition-colors">
            Tracking
          </Link>
          <Link href="/admin/newsletter" className="hover:text-[#1a1a1a] transition-colors">
            Newsletter
          </Link>
          <Link href="/admin/analytics" className="hover:text-[#1a1a1a] transition-colors">
            Analytics
          </Link>
          <Link href="/admin/logo" className="hover:text-[#1a1a1a] transition-colors">
            Logo
          </Link>
          <Link href="/admin/instagram" className="hover:text-[#1a1a1a] transition-colors">
            Instagram
          </Link>
          <Link href="/admin/videos" className="hover:text-[#1a1a1a] transition-colors">
            Videos
          </Link>
          <Link href="/admin/neighborhoods" className="hover:text-[#1a1a1a] transition-colors">
            Neighborhoods
          </Link>
          <Link href="/admin/mediums" className="hover:text-[#1a1a1a] transition-colors">
            Mediums
          </Link>
        </nav>
        <div className="ml-auto">
          <Link href="/" className="text-sm text-[#999] hover:text-[#1a1a1a] transition-colors">
            ← Site
          </Link>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
