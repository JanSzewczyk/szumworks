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
import { FolderGit2Icon, SettingsIcon, UsersIcon } from "lucide-react";

const NAV_ITEMS = [
  { to: "/projekty", label: "Projekty", icon: FolderGit2Icon },
  { to: "/zespol", label: "Zespół", icon: UsersIcon },
  { to: "/ustawienia", label: "Ustawienia", icon: SettingsIcon }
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
      <SidebarInset>
        <header className="flex h-12 items-center border-b border-border px-4">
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
