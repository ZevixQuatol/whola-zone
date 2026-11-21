"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CirclesThree,
  Gear,
  House,
  IdentificationCard,
  LockKey,
  Planet,
  ShieldCheck,
  UserCircle,
} from "@phosphor-icons/react";
import type { Me } from "@/types/account";

const mainItems = [
  { href: "/", label: "寰", icon: House },
  { href: "/domains", label: "域", icon: CirclesThree },
  { href: "/points", label: "点", icon: Planet },
];

const accountItems = [
  { href: "/settings/card", label: "我的名片", icon: IdentificationCard },
  { href: "/settings/profile", label: "个人中心", icon: UserCircle },
  { href: "/settings/account", label: "账号安全", icon: LockKey },
  { href: "/notifications", label: "通知", icon: Bell },
];

const adminItems = [
  { href: "/admin/points", label: "寰点管理", icon: ShieldCheck },
  { href: "/admin/invites", label: "邀请管理", icon: Gear },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

function NavGroup({
  label,
  items,
}: {
  label?: string;
  items: typeof mainItems;
}) {
  const pathname = usePathname();

  return (
    <div className="nav-group">
      {label ? <p className="nav-group-label">{label}</p> : null}
      {items.map(({ href, label: itemLabel, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className="nav-item"
            href={href}
            key={href}
          >
            <Icon aria-hidden size={21} weight={active ? "fill" : "regular"} />
            <span>{itemLabel}</span>
          </Link>
        );
      })}
    </div>
  );
}

export function CommunityNav() {
  return (
    <nav className="community-nav" aria-label="主导航">
      <NavGroup items={mainItems} />
    </nav>
  );
}

export function CommunityUserNav({ role }: { role?: Me["role"] }) {
  return (
    <nav className="community-user-nav" aria-label="用户导航">
      <NavGroup label="我的" items={accountItems} />
      {role === "platform_admin" ? <NavGroup label="平台" items={adminItems} /> : null}
    </nav>
  );
}
