import { BarChart3, Building2, Wallet, CalendarClock, ScrollText, Timer, UserCog, Users } from "lucide-react";
import { AppNav, type NavLink } from "@/components/app-nav";
import { AppHeader } from "@/components/app-header";
import { PreviewBanner } from "@/components/preview-banner";
import { getStaffContext } from "@/lib/data/staff-context";
import { permissions } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/types";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const { profile, preview } = await getStaffContext();

  const links: NavLink[] = [
    { href: "/staff/clienti", label: "Clienti", icon: <Users className="h-4 w-4" />, tone: "soft" },
    { href: "/staff", label: "Cantieri", icon: <Building2 className="h-4 w-4" />, tone: "dark" },
    { href: "/staff/management-cantieri", label: "Management Lavori", icon: <CalendarClock className="h-4 w-4" />, tone: "accent" },
    { href: "/staff/tempi", label: "Tempi", icon: <Timer className="h-4 w-4" /> },
    { href: "/staff/monitor", label: "Monitor", icon: <BarChart3 className="h-4 w-4" /> },
  ];
  const canSeeUsers = permissions.accessUsersPage(profile.role);
  if (canSeeUsers) {
    links.push({ href: "/staff/utenti", label: "Utenti", icon: <UserCog className="h-4 w-4" />, separatorBefore: true });
  }
  if (permissions.viewLogs(profile.role)) {
    links.push({
      href: "/staff/logs",
      label: "Logs",
      icon: <ScrollText className="h-4 w-4" />,
      separatorBefore: !canSeeUsers,
    });
  }
  if (permissions.viewCashflow(profile.role)) {
    links.push({ href: "/staff/cashflow", label: "Cashflow", icon: <Wallet className="h-4 w-4" /> });
  }

  return (
    <>
    {preview && (
      <PreviewBanner targetName={preview.target.display_name} targetRoleLabel={ROLE_LABEL[preview.target.role]} returnPath="/staff/utenti" />
    )}
    <div className="flex min-h-full flex-1 flex-col sm:flex-row">
      <div className="sm:w-56 sm:shrink-0">
        <AppNav links={links} />
      </div>
      <div className="flex flex-1 flex-col">
        <AppHeader title="ZeroCasin Organizer" subtitle={`${profile.display_name} · ${ROLE_LABEL[profile.role]}`} />
        <main className="flex-1 bg-background p-4 sm:p-6">{children}</main>
      </div>
    </div>
    </>
  );
}
