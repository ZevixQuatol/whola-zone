"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { contentApi } from "@/lib/api/content";
import type { Content } from "@/types/content";

export function ReplyComposer({ slug, onCreated }: { slug: string; onCreated?: (reply: Content) => void }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNeedsLogin(false);
    try {
      const result = await contentApi.reply(slug, body);
      setBody("");
      if (onCreated) onCreated(result.reply);
      else router.refresh();
    } catch (cause) {
      const unauthenticated = cause instanceof ApiError && cause.status === 401;
      setNeedsLogin(unauthenticated);
      setError(unauthenticated ? "登录后才能回复。" : cause instanceof ApiError ? cause.message : "暂时无法回复");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="reply-composer" onSubmit={submit}>
      <label htmlFor="reply-body">参与讨论（支持 Markdown）</label>
      <textarea id="reply-body" maxLength={50000} required value={body} onChange={(event) => setBody(event.target.value)} />
      {error ? <p className="form-error" role="alert">{error}{needsLogin ? <Link href="/login"> 前往登录</Link> : null}</p> : null}
      <button className="button secondary" disabled={busy}>{busy ? "回复中…" : "发布回复"}</button>
    </form>
  );
}
