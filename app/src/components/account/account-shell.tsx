"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import type { Me } from "@/types/account";
import { CommunityShell } from "@/components/site/community-shell";
import { AccountNav } from "./account-nav";

export function AccountShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me>();
  const [error, setError] = useState("");

  useEffect(() => {
    accountApi.me()
      .then(setMe)
      .catch((cause) => {
        if (cause instanceof ApiError && cause.status === 401) {
          router.replace("/login");
          return;
        }
        setError(cause instanceof ApiError ? cause.message : "暂时无法读取账号信息");
      });
  }, [router]);

  return (
    <CommunityShell authLookup={false} user={me?.user} wide>
      <div className="account-content">
        {error ? <div className="panel"><p className="form-error" role="alert">{error}</p></div> : null}
        {!error && !me ? <div className="account-loading"><span /><p>正在验证登录状态…</p></div> : null}
        {me ? <><AccountNav role={me.role} />{children}</> : null}
      </div>
    </CommunityShell>
  );
}
