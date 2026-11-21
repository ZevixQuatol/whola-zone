"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { pointApi } from "@/lib/api/point";
import { ApiError } from "@/lib/api/client";
import type { BoundPoint, CardKind, Point } from "@/types/point";
import { PointCard } from "./point-card";
import { kindLabels, PointName } from "./point-meta";

const kinds = Object.entries(kindLabels) as [CardKind, string][];

export function CardPointManager() {
  const [mine, setMine] = useState<BoundPoint[]>([]);
  const [results, setResults] = useState<Point[]>([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<CardKind>("INTEREST");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const bound = useMemo(() => new Set(mine.map((item) => item.point.id)), [mine]);

  async function refresh() {
    const [mineResult, pointResult] = await Promise.all([pointApi.mine(), pointApi.search(query)]);
    setMine(mineResult.items);
    setResults(pointResult.items);
  }

  useEffect(() => {
    let active = true;
    Promise.all([pointApi.mine(), pointApi.search("")])
      .then(([mineResult, pointResult]) => {
        if (!active) return;
        setMine(mineResult.items);
        setResults(pointResult.items);
      })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取名片寰点"); });
    return () => { active = false; };
  }, []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try { setResults((await pointApi.search(query)).items); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "搜索失败"); }
  }

  async function bind(point: Point) {
    setError(""); setMessage("");
    try {
      await pointApi.bind(point.id, kind);
      await refresh();
      setMessage(`已将“${point.name}”加入名片，初始权重为 0。`);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "绑定失败"); }
  }

  async function unbind(point: Point) {
    setError(""); setMessage("");
    try {
      await pointApi.unbind(point.id);
      setMine((current) => current.filter((item) => item.point.id !== point.id));
      setMessage(`已从名片移除“${point.name}”。`);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "移除失败"); }
  }

  async function createAndBind(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const created = await pointApi.create({
        name: String(form.get("name")),
        description: String(form.get("description")),
        aliases: String(form.get("aliases")).split(/[,，]/).map((value) => value.trim()).filter(Boolean),
      });
      await pointApi.bind(created.point.id, kind);
      element.reset();
      await refresh();
      setMessage(`已创建并绑定“${created.point.name}”，初始权重为 0。`);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "创建失败"); }
  }

  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {message ? <p className="form-success" role="status">{message}</p> : null}
      <section className="panel">
        <div className="section-head"><div><h2>我的寰点名片</h2><p>绑定只表达你的选择，参与与认可权重从 0 开始。</p></div><span className="metric">{mine.length} 个寰点</span></div>
        {!mine.length ? <p className="page-lead">还没有绑定寰点，从下面搜索或创建第一个寰点。</p> : null}
        <div className="bound-list">
          {mine.map((item) => (
            <article className="bound-point" key={item.point.id}>
              <div className="weight-block neutral"><strong>{item.weight.composite.toFixed(1)}</strong><span>初始权重</span></div>
              <div><h3><PointName point={item.point} /></h3><p>{kindLabels[item.kind]} · 参与 {item.weight.participation} · 认可 {item.weight.recognition}</p></div>
              <button className="button secondary" onClick={() => unbind(item.point)}>移除</button>
            </article>
          ))}
        </div>
      </section>

      <div className="point-layout">
        <section className="panel">
          <h2>搜索并绑定</h2>
          <form className="search-bar" onSubmit={search}>
            <input aria-label="搜索可绑定寰点" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入寰点名称或别名" />
            <button className="button">搜索</button>
          </form>
          <div className="field compact"><label htmlFor="card-kind">在名片中的分类</label><select id="card-kind" value={kind} onChange={(event) => setKind(event.target.value as CardKind)}>{kinds.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
          <div className="point-grid compact-grid">
            {results.map((item) => <PointCard key={item.id} point={item} action={<button className="button secondary" disabled={bound.has(item.id)} onClick={() => bind(item)}>{bound.has(item.id) ? "已绑定" : "加入名片"}</button>} />)}
          </div>
        </section>
        <aside className="context-panel panel">
          <h2>创建并绑定</h2>
          <form onSubmit={createAndBind}>
            <div className="field"><label htmlFor="card-point-name">规范名称</label><input id="card-point-name" name="name" maxLength={80} required /></div>
            <div className="field"><label htmlFor="card-point-description">描述</label><textarea id="card-point-description" name="description" rows={4} maxLength={1000} /></div>
            <div className="field"><label htmlFor="card-point-aliases">别名</label><input id="card-point-aliases" name="aliases" placeholder="多个别名用逗号分隔" /></div>
            <button className="button">创建并加入名片</button>
          </form>
        </aside>
      </div>
    </>
  );
}
