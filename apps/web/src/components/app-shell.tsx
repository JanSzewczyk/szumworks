import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  Toaster,
  useSidebar
} from "@szum-tech/design-system";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  CalendarClockIcon,
  FolderGit2Icon,
  LayoutDashboardIcon,
  ListTodoIcon,
  SettingsIcon,
  UsersIcon
} from "lucide-react";

import { StaleNotice } from "~/components/load-states.tsx";
import { ui } from "~/i18n/index.ts";

const NAV_ITEMS = [
  { icon: LayoutDashboardIcon, label: "dashboard", to: "/pulpit" },
  { icon: ListTodoIcon, label: "tasks", to: "/zadania" },
  { icon: CalendarClockIcon, label: "schedule", to: "/harmonogram" },
  { icon: FolderGit2Icon, label: "projects", to: "/projekty" },
  { icon: UsersIcon, label: "team", to: "/zespol" },
  { icon: SettingsIcon, label: "settings", to: "/ustawienia" }
] as const;

function NavMenu() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();

  return (
    <SidebarMenu>
      {NAV_ITEMS.map((item) => (
        <SidebarMenuItem key={item.to}>
          <SidebarMenuButton asChild isActive={pathname.startsWith(item.to)}>
            <Link onClick={() => setOpenMobile(false)} to={item.to}>
              <item.icon />
              <span>{ui().nav[item.label]}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export function AppShell() {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <span className="text-heading-h4 px-2">Szumworks</span>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <NavMenu />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="border-border flex h-12 items-center border-b px-4">
          <SidebarTrigger aria-label={ui().app.menu} />
        </header>
        <div className="flex flex-col gap-6 p-6">
          <StaleNotice />
          <Outlet />
        </div>
      </SidebarInset>
      <Toaster />
    </SidebarProvider>
  );
}
