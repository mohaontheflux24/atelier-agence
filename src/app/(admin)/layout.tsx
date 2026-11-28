import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/queries";
import { Sidebar } from "@/components/sidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  const settings = await getSettings();
  return (
    <div className="min-h-screen">
      <Sidebar userName={session.name || session.email} agencyName={settings.agencyName} />
      <div className="lg:pl-[236px]">
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
