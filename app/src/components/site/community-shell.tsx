import Link from "next/link";
import type { Me } from "@/types/account";
import { CommunityNav } from "./community-nav";
import { CommunityToolbar } from "./sidebar-account";

export function BrandLink() {
  return (
    <Link className="brand-lockup" href="/" aria-label="寰域首页">
      <span className="brand-mark" aria-hidden>寰</span>
      <span>
        <strong>寰域</strong>
        <small>连接每一种可能</small>
      </span>
    </Link>
  );
}

export function CommunityShell({
  children,
  sidebarContent,
  toolbar,
  toolbarTail,
  authAction,
  user,
  wide = false,
  feedScroll = false,
  authLookup = true,
}: {
  children: React.ReactNode;
  sidebarContent?: React.ReactNode;
  toolbar?: React.ReactNode;
  toolbarTail?: React.ReactNode;
  authAction?: React.ReactNode;
  user?: Me["user"];
  wide?: boolean;
  feedScroll?: boolean;
  authLookup?: boolean;
}) {
  return (
    <div className={`community-page${feedScroll ? " feed-scroll-page" : ""}`}>
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <div className={`community-frame${wide ? " community-frame-wide" : ""}`}>
        <aside className="community-sidebar">
          <BrandLink />
          <CommunityNav />
          {sidebarContent ? <div className="sidebar-discovery">{sidebarContent}</div> : null}
        </aside>
        <main className="community-main" id="main-content">
          <CommunityToolbar authAction={authAction} initialUser={user} key={user?.handle ?? "guest"} lookup={authLookup} tail={toolbarTail}>
            {toolbar}
          </CommunityToolbar>
          {children}
        </main>
      </div>
    </div>
  );
}
