"use client";

import Link from "next/link";
import { Bell, SignOut, UserCircle, UserCircleCheck, UserSwitch } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import type { Me } from "@/types/account";
import { DevelopmentAction } from "./development-action";
import { ThemeSwitch } from "./theme-switch";

export function CommunityToolbar({
  children,
  authAction,
  tail,
  initialUser,
  lookup = true,
}: {
  children?: React.ReactNode;
  authAction?: React.ReactNode;
  tail?: React.ReactNode;
  initialUser?: Me["user"];
  lookup?: boolean;
}) {
  const [user, setUser] = useState(initialUser);
  const [loading, setLoading] = useState(lookup && !initialUser);
  const [logoutError, setLogoutError] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    if (!lookup || initialUser) return;
    let active = true;
    accountApi.me()
      .then((result) => {
        if (active) setUser(result.user);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialUser, lookup]);

  async function logout() {
    setLogoutBusy(true);
    setLogoutError("");
    try {
      await accountApi.logout();
      setUser(undefined);
      window.location.replace("/");
    } catch (cause) {
      setLogoutError(cause instanceof ApiError ? cause.message : "暂时无法退出登录");
      setLogoutBusy(false);
    }
  }

  let account: React.ReactNode;
  if (loading && !user) {
    account = <span className="toolbar-avatar" aria-label="正在读取登录状态"><UserCircle className="user-icon user-icon-guest" aria-hidden size={23} /></span>;
  } else if (user) {
    account = (
      <details className="toolbar-account">
        <summary className="toolbar-avatar" aria-label="用户菜单">
          <UserCircleCheck className="user-icon user-icon-auth" aria-hidden size={23} />
        </summary>
        <div className="account-menu" role="group" aria-label="用户菜单项">
          <DevelopmentAction feature="多账号切换"><UserSwitch aria-hidden size={18} />多账号切换</DevelopmentAction>
          <hr />
          <Link href="/settings/profile"><UserCircle aria-hidden size={18} />个人中心</Link>
          <Link href="/notifications"><Bell aria-hidden size={18} />消息</Link>
          <button type="button" disabled={logoutBusy} onClick={logout}><SignOut aria-hidden size={18} />{logoutBusy ? "退出中…" : "退出登录"}</button>
          {logoutError ? <p className="form-error" role="alert">{logoutError}</p> : null}
        </div>
      </details>
    );
  } else {
    account = <Link className="toolbar-avatar" href="/login" aria-label="登录"><UserCircle className="user-icon user-icon-guest" aria-hidden size={23} /></Link>;
  }

  return (
    <div className="community-toolbar">
      {children}
      {user ? authAction : null}
      {user && authAction ? <span className="toolbar-divider" aria-hidden /> : null}
      {tail}
      <ThemeSwitch />
      {account}
    </div>
  );
}
