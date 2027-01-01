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
  Toaster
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

const NAV_ITEMS = [
  { icon: LayoutDashboardIcon, label: "Pulpit", to: "/pulpit" },
  { icon: ListTodoIcon, label: "Zadania", to: "/zadania" },
  { icon: CalendarClockIcon, label: "Harmonogram", to: "/harmonogram" },
  { icon: FolderGit2Icon, label: "Projekty", to: "/projekty" },
  { icon: UsersIcon, label: "Zespół", to: "/zespol" },
  { icon: SettingsIcon, label: "Ustawienia", to: "/ustawienia" }
] as const;

export function AppShell() {
  const { pathname } = useLocation();

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <span className="text-heading-h4 px-2">Szumworks</span>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV_ITEMS.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={pathname.startsWith(item.to)}>
                      <Link to={item.to}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="border-border flex h-12 items-center border-b px-4">
          <SidebarTrigger aria-label="Pokaż lub ukryj menu" />
        </header>
        <div className="flex flex-col gap-6 p-6">
          <Outlet />
        </div>
      </SidebarInset>
      <Toaster />
    </SidebarProvider>
  );
}
