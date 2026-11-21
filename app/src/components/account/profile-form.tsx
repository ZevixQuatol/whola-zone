"use client";

import { FormEvent, useEffect, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import type { AccountUser } from "@/types/account";

export function ProfileForm() {
  const [user, setUser] = useState<AccountUser>();
  const [message, setMessage] = useState("");
  useEffect(() => { accountApi.me().then((result) => setUser(result.user)).catch(() => { window.location.href = "/login"; }); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const phone = String(form.get("phone")).trim();
    const handle = String(form.get("handle")).trim();
    if (!email && !phone && !handle) {
      setMessage("邮箱、手机号码或用户名至少保留一项");
      return;
    }
    try {
      const result = await accountApi.updateProfile({
        email, phone, handle,
        displayName: String(form.get("displayName")),
        bio: String(form.get("bio")),
        location: String(form.get("location")),
      });
      setUser(result.user); setMessage("公开资料已更新");
    } catch (cause) { setMessage(cause instanceof ApiError ? cause.message : "更新失败"); }
  }
  if (!user) return <p className="page-lead">正在读取账号资料…</p>;
  return (
    <form className="panel" onSubmit={submit}>
      <fieldset className="profile-identifiers">
        <legend>登录标识</legend>
        <p>至少保留一项，三项均可用于登录。</p>
        <div className="field"><label htmlFor="email">邮箱</label><input id="email" name="email" type="email" defaultValue={user.email} autoComplete="email" /></div>
        <div className="field"><label htmlFor="phone">手机号码</label><input id="phone" name="phone" type="tel" defaultValue={user.phone} autoComplete="tel" /></div>
        <div className="field"><label htmlFor="handle">用户名</label><input id="handle" name="handle" defaultValue={user.handle} minLength={3} maxLength={32} pattern="[a-zA-Z0-9_]+" autoComplete="username" /></div>
      </fieldset>
      <div className="field"><label htmlFor="displayName">昵称</label><input id="displayName" name="displayName" defaultValue={user.displayName} maxLength={64} autoComplete="nickname" required /></div>
      <div className="field"><label htmlFor="bio">个人简介</label><textarea id="bio" name="bio" defaultValue={user.bio} maxLength={500} rows={6} /></div>
      <div className="field"><label htmlFor="location">所在地区</label><input id="location" name="location" defaultValue={user.location} maxLength={80} /></div>
      {message ? <p className="form-success" role="status">{message}</p> : null}
      <button className="button">保存资料</button>
    </form>
  );
}
