"use client";

import { Trash } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { accountApi } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import { contentApi } from "@/lib/api/content";

export function OwnerDeleteAction({ author, slug }: { author: string; slug: string }) {
  const [mine, setMine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    accountApi.me()
      .then((result) => {
        if (active) setMine(result.user.handle === author);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [author]);

  async function remove() {
    if (!window.confirm("帖子删除后无法恢复，回复和关联数据也会一并删除。确定删除吗？")) return;
    setBusy(true);
    setError("");
    try {
      await contentApi.delete(slug);
      window.location.replace("/");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "暂时无法删除帖子");
      setBusy(false);
    }
  }

  if (!mine) return null;
  return (
    <>
      <button type="button" disabled={busy} onClick={remove}>
        <Trash aria-hidden size={17} />{busy ? "删除中…" : "删除帖子"}
      </button>
      {error ? <span className="form-error" role="alert">{error}</span> : null}
    </>
  );
}
