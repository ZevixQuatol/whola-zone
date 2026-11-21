"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { pointApi } from "@/lib/api/point";
import { ApiError } from "@/lib/api/client";
import type { Point } from "@/types/point";
import { PointCard } from "./point-card";

export function PointDirectory({ initialQuery = "" }: { initialQuery?: string }) {
  const [items, setItems] = useState<Point[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<Point>();

  async function load(value = query) {
    setLoading(true);
    setError("");
    try {
      const result = await pointApi.search(value);
      setItems(result.items);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "暂时无法读取寰点");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    pointApi.search(initialQuery)
      .then((result) => { if (active) setItems(result.items); })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取寰点"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialQuery]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await load(query);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const result = await pointApi.create({
        name: String(form.get("name")),
        description: String(form.get("description")),
        aliases: String(form.get("aliases")).split(/[,，]/).map((value) => value.trim()).filter(Boolean),
      });
      setCreated(result.point);
      setItems((current) => [result.point, ...current]);
      element.reset();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setError("登录后才能创建寰点。你仍可以继续搜索和浏览。 ");
        return;
      }
      setError(cause instanceof ApiError ? cause.message : "暂时无法创建寰点");
    }
  }

  return (
    <div className="point-layout">
      <section>
        <form className="search-bar" onSubmit={search}>
          <input aria-label="搜索寰点" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索 Go、React、分布式系统…" />
          <button className="button">搜索</button>
        </form>
        {error ? <p className="form-error" role="alert">{error}<Link href="/login"> 前往登录</Link></p> : null}
        {loading ? <div className="point-skeleton" aria-label="正在探索寰点"><span /><span /><span /><span /></div> : null}
        {!loading && !items.length ? <div className="empty-state"><h2>没有找到匹配的寰点</h2><p>换一个关键词，或者在右侧创建新的寰点。</p></div> : null}
        <div className="point-grid">{items.map((item) => <PointCard key={item.id} point={item} />)}</div>
      </section>
      <aside className="context-panel">
        <h2>创建寰点</h2>
        <p>新寰点会立即进入寰，但创建本身不代表能力或权威认证。</p>
        <form onSubmit={create}>
          <div className="field"><label htmlFor="point-name">规范名称</label><input id="point-name" name="name" maxLength={80} required /></div>
          <div className="field"><label htmlFor="point-description">描述</label><textarea id="point-description" name="description" rows={4} maxLength={1000} /></div>
          <div className="field"><label htmlFor="point-aliases">别名</label><input id="point-aliases" name="aliases" placeholder="多个别名用逗号分隔" /></div>
          <button className="button">创建</button>
        </form>
        {created ? <p className="form-success" role="status">已创建：<Link href={`/points/${created.slug}`}>{created.name}</Link></p> : null}
      </aside>
    </div>
  );
}
