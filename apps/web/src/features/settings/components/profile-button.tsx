import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar
} from "@szum-tech/design-system";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { queries } from "~/api/queries";

import { initials } from "~/utils/initials";

/** Who the user is on GitHub, and the way to the settings. Without an identity it is a plain settings link. */
export function ProfileButton() {
  const { t } = useTranslation("nav");
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const { data: identity } = useQuery(queries.identity());
  const settings = t("settings");
  const isActive = pathname.startsWith("/settings");

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={isActive} size="lg" tooltip={settings}>
          <Link
            aria-current={isActive ? "page" : undefined}
            aria-label={identity ? `${identity.name}, ${settings}` : settings}
            onClick={() => setOpenMobile(false)}
            to="/settings"
          >
            {identity ? (
              <>
                <Avatar>
                  <AvatarImage alt="" src={identity.avatarUrl} />
                  <AvatarFallback>{initials(identity.name)}</AvatarFallback>
                </Avatar>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-medium">{identity.name}</span>
                  <span className="text-muted-foreground text-body-xs truncate">{identity.login}</span>
                </span>
                <SettingsIcon className="text-muted-foreground" />
              </>
            ) : (
              <>
                <Avatar>
                  <AvatarFallback>
                    <SettingsIcon />
                  </AvatarFallback>
                </Avatar>
                <span>{settings}</span>
              </>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
