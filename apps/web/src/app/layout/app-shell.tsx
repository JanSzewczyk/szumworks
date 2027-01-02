import {
  Separator,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  Toaster,
  useSidebar
} from "@szum-tech/design-system";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  CalendarClockIcon,
  ChartColumnIcon,
  FlaskConicalIcon,
  FolderGit2Icon,
  LayoutDashboardIcon,
  ListTodoIcon,
  UsersIcon,
  WaypointsIcon,
  WorkflowIcon
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { ClaudeUsage } from "~/features/claude-usage";
import { ProfileButton } from "~/features/settings";
import { useTheme } from "~/lib/theme";
import { APP_VERSION } from "~/lib/version";
import { AppBreadcrumbs } from "./app-breadcrumbs";
import { AppLogo } from "./app-logo";
import { StaleNotice } from "./load-states";

const NAV_ITEMS = [
  { icon: LayoutDashboardIcon, label: "dashboard", to: "/dashboard" },
  { icon: ListTodoIcon, label: "tasks", to: "/tasks" },
  { icon: WorkflowIcon, label: "runs", to: "/runs" },
  { icon: CalendarClockIcon, label: "schedule", to: "/schedule" },
  { icon: ChartColumnIcon, label: "statistics", to: "/statistics" },
  { icon: FlaskConicalIcon, label: "evaluations", to: "/evaluations" },
  { icon: WaypointsIcon, label: "flows", to: "/flows" },
  { icon: FolderGit2Icon, label: "projects", to: "/projects" },
  { icon: UsersIcon, label: "team", to: "/team" }
] as const;

/** `SidebarProvider` writes this cookie but leaves reading it to the app. */
function wasCollapsed(): boolean {
  return document.cookie.split("; ").includes("sidebar_state=false");
}

function HomeLink() {
  const { setOpenMobile } = useSidebar();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton asChild size="lg" tooltip="Szumworks">
          <Link aria-label={`Szumworks v${APP_VERSION}`} onClick={() => setOpenMobile(false)} to="/dashboard">
            <AppLogo />
            <span className="grid min-w-0 flex-1">
              <span className="text-heading-h4 truncate">Szumworks</span>
              <span className="text-muted-foreground text-body-xs truncate">v{APP_VERSION}</span>
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function NavMenu() {
  const { t } = useTranslation("nav");
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();

  return (
    <SidebarMenu className="gap-1">
      {NAV_ITEMS.map((item) => {
        const label = t(item.label);
        const isActive = pathname.startsWith(item.to);
        return (
          <SidebarMenuItem key={item.to}>
            <SidebarMenuButton asChild isActive={isActive} tooltip={label}>
              <Link aria-current={isActive ? "page" : undefined} onClick={() => setOpenMobile(false)} to={item.to}>
                <item.icon />
                <span>{label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function AppShell() {
  const { t } = useTranslation(["nav", "app"]);
  return (
    <SidebarProvider defaultOpen={!wasCollapsed()}>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <HomeLink />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <nav aria-label={t("label")}>
                <NavMenu />
              </nav>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <ProfileButton />
        </SidebarFooter>
        <SidebarRail aria-label={t("app:menu")} title={t("app:menu")} />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="border-border bg-background/80 sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b px-4 backdrop-blur">
          <SidebarTrigger aria-label={t("app:menu")} className="-ms-1" />
          <Separator className="me-2 h-4! self-center!" orientation="vertical" />
          <AppBreadcrumbs />
          <div className="ms-auto flex shrink-0 items-center">
            <ClaudeUsage />
          </div>
        </header>
        <div className="flex flex-col gap-6 p-6">
          <StaleNotice />
          <Outlet />
        </div>
      </SidebarInset>
      <Toaster theme={useTheme()} />
    </SidebarProvider>
  );
}
