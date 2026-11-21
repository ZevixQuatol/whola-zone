"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";

type Identifier = "email" | "phone" | "handle";

const identifiers: Record<Identifier, {
  label: string;
  type: "email" | "tel" | "text";
  autoComplete: string;
}> = {
  email: { label: "邮箱", type: "email", autoComplete: "email" },
  phone: { label: "手机号码", type: "tel", autoComplete: "tel" },
  handle: { label: "用户名", type: "text", autoComplete: "username" },
};

export function RegisterForm({ initialInvite = "" }: { initialInvite?: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState<Identifier>("email");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== String(form.get("confirmPassword"))) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    const inviteCode = String(form.get("inviteCode")).trim();
    const value = String(form.get("identifier")).trim();
    const identity = identifier === "email"
      ? { email: value }
      : identifier === "phone"
        ? { phone: value }
        : { handle: value };
    try {
      await accountApi.register({
        inviteCode: inviteCode || undefined, ...identity, password,
        displayName: String(form.get("displayName")),
      });
      router.push("/settings/profile");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "暂时无法注册，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-panel" onSubmit={submit}>
      <h2>注册</h2>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="identifier-switch" role="group" aria-label="注册方式">
        {(Object.keys(identifiers) as Identifier[]).map((key) => (
          <button
            aria-pressed={identifier === key}
            key={key}
            onClick={() => { setIdentifier(key); setError(""); }}
            type="button"
          >
            {identifiers[key].label}
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="identifier">{identifiers[identifier].label}</label>
        <input
          autoComplete={identifiers[identifier].autoComplete}
          id="identifier"
          key={identifier}
          maxLength={identifier === "handle" ? 32 : 254}
          minLength={identifier === "handle" ? 3 : undefined}
          name="identifier"
          pattern={identifier === "handle" ? "[a-zA-Z0-9_]+" : undefined}
          type={identifiers[identifier].type}
          required
        />
      </div>
      <div className="field"><label htmlFor="password">密码</label><input id="password" name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></div>
      <div className="field"><label htmlFor="confirmPassword">确认密码</label><input id="confirmPassword" name="confirmPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></div>
      <div className="field"><label htmlFor="displayName">昵称</label><input id="displayName" name="displayName" maxLength={64} autoComplete="nickname" required /></div>
      <div className="field"><label htmlFor="inviteCode">邀请码（选填）</label><input id="inviteCode" name="inviteCode" defaultValue={initialInvite} autoComplete="off" /></div>
      <button className="button" disabled={busy} type="submit">{busy ? "创建中…" : "创建账号"}</button>
    </form>
  );
}
