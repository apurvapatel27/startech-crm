import { PageHeader } from "@/components/shell/page-header"
import { can } from "@/lib/roles"
import { getSession } from "@/lib/session"
import { SettingsTabs } from "./settings-tabs"

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  const session = await getSession()
  const role = session?.profile.role
  const tabs = [
    { href: "/settings/users", label: "Users", show: !!role && can(role, "users") },
    { href: "/settings/vendors", label: "Vendors", show: !!role && can(role, "vendors") },
    { href: "/settings/integrations", label: "Integrations", show: !!role && can(role, "integrations") },
    { href: "/settings/activity", label: "Activity", show: !!role && can(role, "activity") },
  ].filter((t) => t.show)

  return (
    <>
      <PageHeader title="Settings" breadcrumbs={[{ label: "Admin" }, { label: "Settings" }]} className="mb-4" />
      {tabs.length > 1 && <SettingsTabs tabs={tabs} />}
      {children}
    </>
  )
}
