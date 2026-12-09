"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import { LogOut, Presentation, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  SIDEBAR_DASHBOARD,
  SIDEBAR_SUPERADMIN,
  basePath,
} from "@/constants/menu-sidebar";
import { LogoutAction } from "@/app/(auth)/login/actions";
import { cn } from "@/lib/utils";

export type SidebarUser = {
  username: string;
  nama: string;
  role: "superadmin" | "admin";
};

export function AppSidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();

  // Hilangkan basePath jika pathname menyertakannya.
  const normalizedPath = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length) || "/"
    : pathname;

  const menu = [
    ...SIDEBAR_DASHBOARD,
    // ...(user.role === "superadmin" ? SIDEBAR_SUPERADMIN : []),
  ];

  return (
    <Sidebar>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="h-auto py-2">
              <div className="flex w-full items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-teal-500 text-white">
                  <Presentation className="size-4" />
                </div>

                <div className="flex flex-col gap-0.5 text-left leading-none">
                  <span className="text-sm font-semibold">Dashboard</span>
                  <span className="text-xs text-muted-foreground">
                    Administrator
                  </span>
                </div>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {menu.map((item) => {
              // "/admin" hanya aktif bila tepat di halaman itu, agar tidak ikut
              // menyala di setiap sub-halaman /admin/...
              const isActive =
                normalizedPath === item.path ||
                (item.path !== "/admin" &&
                  normalizedPath.startsWith(`${item.path}/`));

              const fullPath = `${basePath}${item.path}`;

              return (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={isActive}
                    className="mb-4 h-auto p-0"
                  >
                    <a
                      href={fullPath}
                      className={cn(
                        "flex h-auto w-full items-center gap-1 rounded-md px-4 py-2 transition-colors",
                        isActive
                          ? "bg-teal-500! text-white hover:bg-teal-500 hover:text-white"
                          : "hover:bg-muted",
                      )}
                    >
                      {item.icon && <item.icon className="size-4" />}
                      <span>{item.title}</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="flex items-center gap-2 rounded-md border p-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
            <UserRound className="size-4" />
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium">{user.nama}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.username} · {user.role}
            </p>
          </div>
          <form action={LogoutAction}>
            <button
              type="submit"
              title="Keluar"
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-red-500 cursor-pointer"
            >
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
