"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { pointSymbol } from "@/components/point/point-meta";
import { CommunityShell } from "@/components/site/community-shell";
import { ApiError } from "@/lib/api/client";
import { contentApi } from "@/lib/api/content";
import { domainApi } from "@/lib/api/domain";
import { pointApi } from "@/lib/api/point";
import type { Domain } from "@/types/domain";
import type { Point } from "@/types/point";

export function ContentEditor() {
  const router = useRouter();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [points, setPoints] = useState<Point[]>([]);
  const [domainID, setDomainID] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    let active = true;
    const memberships = domainApi.mine().catch((cause) => {
      if (cause instanceof ApiError && cause.status === 401) return { items: [] };
      throw cause;
    });
    Promise.all([pointApi.search("", 100), memberships])
      .then(([availablePoints, joinedDomains]) => {
        if (!active) return;
        setPoints(availablePoints.items);
        setDomains(joinedDomains.items);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取发布选项");
      });
    return () => { active = false; };
  }, []);

  function togglePoint(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 10) next.add(id);
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !body.trim()) {
      setPreview(false);
      setError("请填写标题和 Markdown 正文。");
      return;
    }
    setBusy(true);
    setError("");
    setNeedsLogin(false);
    try {
      const input = { title, bodyMd: body, pointIds: [...selected] };
      const result = await contentApi.create({
        ...input,
        domainId: domainID || undefined,
      });
      router.push(`/posts/${result.content.slug}`);
    } catch (cause) {
      const unauthenticated = cause instanceof ApiError && cause.status === 401;
      setNeedsLogin(unauthenticated);
      setError(unauthenticated ? "登录后才能发布内容。" : cause instanceof ApiError ? cause.message : "暂时无法保存内容");
    } finally {
      setBusy(false);
    }
  }

  const options = (
    <aside className="content-editor-options" aria-label="内容归属">
      <section className="content-option-section">
        <header>
          <strong>域</strong>
          <small>选择内容归属，默认发布到寰</small>
        </header>
        <div className="field">
          <label htmlFor="content-domain">选择域</label>
          <select
            id="content-domain"
            name="domainId"
            value={domainID}
            onChange={(event) => setDomainID(event.target.value)}
          >
            <option value="">寰</option>
            {domains.map((domain) => <option key={domain.id} value={domain.id}>{domain.name}</option>)}
          </select>
        </div>
      </section>
      <fieldset className="domain-seeds content-option-section">
        <legend>
          <strong>寰点</strong>
          <small>{selected.size} / 10</small>
        </legend>
        <p>至少选择一个与正文相关的寰点</p>
        <div className="domain-seed-list">
          {points.map((point) => (
            <label key={point.id}>
              <input
                type="checkbox"
                checked={selected.has(point.id)}
                disabled={!selected.has(point.id) && selected.size >= 10}
                onChange={() => togglePoint(point.id)}
              />
              <span>{pointSymbol(point.origin, point.authority)} {point.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </aside>
  );

  return (
    <CommunityShell wide feedScroll sidebarContent={options}>
      <form className="content-editor" onSubmit={submit}>
        <section className="content-editor-workspace">
          {error ? <p className="form-error content-editor-error" role="alert">{error}{needsLogin ? <Link href="/login"> 前往登录</Link> : null}</p> : null}
          <div className="content-editor-title">
            <label htmlFor="content-title">标题</label>
            <input
              id="content-title"
              maxLength={200}
              placeholder="输入内容标题"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <button className="button" disabled={busy || selected.size === 0}>
              {busy ? "发布中…" : "发布内容"}
            </button>
          </div>
          <div className="markdown-editor">
            <div className="markdown-editor-toolbar">
              <div aria-label="正文视图">
                <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>编辑</button>
                <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>预览</button>
              </div>
              <span>Markdown</span>
            </div>
            {preview ? (
              <div className="markdown-editor-preview markdown-body" role="region" aria-label="Markdown 预览">
                {body ? <ReactMarkdown>{body}</ReactMarkdown> : <p>正文预览会显示在这里。</p>}
              </div>
            ) : (
              <div className="markdown-editor-input">
                <label htmlFor="content-body">Markdown 正文</label>
                <textarea
                  id="content-body"
                  maxLength={50000}
                  placeholder="开始写作…"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                />
              </div>
            )}
            <footer className="markdown-editor-status">
              <span>发布后不能修改，只能删除后重发</span>
              <span>{body.length.toLocaleString("zh-CN")} / 50,000</span>
            </footer>
          </div>
        </section>
      </form>
    </CommunityShell>
  );
}
