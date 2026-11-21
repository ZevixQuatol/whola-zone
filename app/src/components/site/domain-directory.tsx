"use client";

import { UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { pointSymbol } from "@/components/point/point-meta";
import { ApiError } from "@/lib/api/client";
import { domainApi } from "@/lib/api/domain";
import { pointApi } from "@/lib/api/point";
import type { Domain } from "@/types/domain";
import type { Point } from "@/types/point";

export function DomainDirectory() {
  const [items, setItems] = useState<Domain[]>([]);
  const [points, setPoints] = useState<Point[]>([]);
  const [joined, setJoined] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  useEffect(() => {
    let active = true;
    const mine = domainApi.mine().catch((cause) => {
      if (cause instanceof ApiError && cause.status === 401) return { items: [] };
      throw cause;
    });
    Promise.all([domainApi.list(), pointApi.search("", 100), mine])
      .then(([domains, availablePoints, memberships]) => {
        if (!active) return;
        setItems(domains.items);
        setPoints(availablePoints.items);
        setJoined(new Set(memberships.items.map((item) => item.id)));
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取域");
      })
      .finally(() => {
        if (active) setLoading(false);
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

  function showError(cause: unknown, fallback: string) {
    const unauthenticated = cause instanceof ApiError && cause.status === 401;
    setNeedsLogin(unauthenticated);
    setError(unauthenticated ? "登录后才能完成此操作。" : cause instanceof ApiError ? cause.message : fallback);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy("create");
    setError("");
    setMessage("");
    setNeedsLogin(false);
    try {
      const result = await domainApi.create({
        name: String(new FormData(form).get("name")),
        description: String(new FormData(form).get("description")),
        seedPointIds: [...selected],
      });
      setItems((current) => [result.domain, ...current]);
      setJoined((current) => new Set(current).add(result.domain.id));
      setSelected(new Set());
      setMessage(`已创建域：${result.domain.name}`);
      form.reset();
    } catch (cause) {
      showError(cause, "暂时无法创建域");
    } finally {
      setBusy("");
    }
  }

  async function changeMembership(domain: Domain) {
    const isJoined = joined.has(domain.id);
    setBusy(domain.id);
    setError("");
    setMessage("");
    setNeedsLogin(false);
    try {
      if (isJoined) await domainApi.leave(domain.id);
      else await domainApi.join(domain.id);
      setJoined((current) => {
        const next = new Set(current);
        if (isJoined) next.delete(domain.id);
        else next.add(domain.id);
        return next;
      });
      setItems((current) => current.map((item) => item.id === domain.id
        ? { ...item, memberCount: Math.max(0, item.memberCount + (isJoined ? -1 : 1)) }
        : item));
      setMessage(isJoined ? `已退出：${domain.name}` : `已加入：${domain.name}`);
    } catch (cause) {
      showError(cause, isJoined ? "暂时无法退出域" : "暂时无法加入域");
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <header className="directory-header">
        <div>
          <p className="section-kicker">用户共同形成的小寰</p>
          <h1>找到一群人，持续讨论同一件事。</h1>
          <p>创建域时选择种子寰点；成员与内容参与会逐步沉淀域和寰点的契合度。</p>
        </div>
      </header>

      <div className="point-layout">
        <section>
          {error ? <p className="form-error" role="alert">{error}{needsLogin ? <Link href="/login"> 前往登录</Link> : null}</p> : null}
          {message ? <p className="form-success" role="status">{message}</p> : null}
          {loading ? <div className="point-skeleton" aria-label="正在读取域"><span /><span /><span /><span /></div> : null}
          {!loading && !items.length ? <div className="empty-state"><h2>还没有域</h2><p>从右侧选择种子寰点，创建第一个域。</p></div> : null}
          <div className="domain-grid" aria-label="域目录">
            {items.map((domain) => {
              const isJoined = joined.has(domain.id);
              return (
                <article className="domain-card" id={domain.slug} key={domain.id}>
                  <div className="domain-mark" aria-hidden>{domain.name.slice(0, 1)}</div>
                  <div className="domain-copy">
                    <h2>{domain.name}</h2>
                    <p>{domain.description}</p>
                    <div className="domain-points" aria-label={`${domain.name}的种子寰点`}>
                      {domain.seedPoints.map((point) => (
                        <span key={point.id}>{pointSymbol(point.origin, point.authority)} {point.name}</span>
                      ))}
                    </div>
                  </div>
                  <footer>
                    <span><UsersThree aria-hidden size={18} />{domain.memberCount} 位成员</span>
                    <button
                      className={`button ${isJoined ? "secondary" : ""}`}
                      disabled={busy === domain.id}
                      onClick={() => changeMembership(domain)}
                    >
                      {busy === domain.id ? "处理中…" : isJoined ? "退出域" : "加入域"}
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="context-panel">
          <h2>创建域</h2>
          <p>创建者自动成为普通成员。种子寰点用于界定域的初始讨论范围。</p>
          <form onSubmit={create}>
            <div className="field"><label htmlFor="domain-name">名称</label><input id="domain-name" name="name" maxLength={80} required /></div>
            <div className="field"><label htmlFor="domain-description">描述</label><textarea id="domain-description" name="description" maxLength={1000} required /></div>
            <fieldset className="domain-seeds">
              <legend>种子寰点（2–10 个）</legend>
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
            <button className="button" disabled={selected.size < 2 || busy === "create"}>
              {busy === "create" ? "创建中…" : "创建域"}
            </button>
          </form>
        </aside>
      </div>
    </>
  );
}
