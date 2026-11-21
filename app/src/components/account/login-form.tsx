"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { FormEvent, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await accountApi.login({ login: String(form.get("login")), password: String(form.get("password")) });
      router.push("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "暂时无法登录，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-panel" onSubmit={submit}>
      <h2>登录</h2>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="field"><label htmlFor="login">用户名/手机号/邮箱</label><input id="login" name="login" autoComplete="username" required /></div>
      <div className="field">
        <label htmlFor="password">密码</label>
        <div className="password-input">
          <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required />
          <button
            aria-label={showPassword ? "隐藏密码" : "显示密码"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            {showPassword ? <EyeSlash aria-hidden size={19} /> : <Eye aria-hidden size={19} />}
          </button>
        </div>
      </div>
      <button className="button" disabled={busy} type="submit">{busy ? "登录中…" : "登录"}</button>
      <div className="form-links"><Link href="/forgot-password">忘记密码</Link></div>
    </form>
  );
}
