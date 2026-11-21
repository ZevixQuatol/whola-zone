import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Point } from "@/types/point";
import { CardPointManager } from "./card-point-manager";
import { PointDirectory } from "./point-directory";
import { pointSymbol } from "./point-meta";

const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  create: vi.fn(),
  mine: vi.fn(),
  bind: vi.fn(),
  unbind: vi.fn(),
}));

vi.mock("@/lib/api/point", () => ({
  pointApi: mocks,
}));

const goPoint: Point = {
  id: "10000000-0000-4000-8000-000000000001",
  slug: "go",
  name: "Go",
  description: "简洁、高效并支持并发的编程语言。",
  origin: "SYSTEM_PRESET",
  authority: "PLATFORM",
  state: "ACTIVE",
  boundCount: 3,
  createdAt: "2026-07-15T00:00:00Z",
};

describe("Point UI", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.search.mockResolvedValue({ items: [goPoint] });
    mocks.mine.mockResolvedValue({ items: [] });
    mocks.bind.mockResolvedValue(undefined);
    mocks.unbind.mockResolvedValue(undefined);
  });

  it("uses the agreed symbol priority for point names", () => {
    expect(pointSymbol("SYSTEM_PRESET", "PLATFORM")).toBe("★");
    expect(pointSymbol("USER_DEFINED", "PUBLIC_STANDARD")).toBe("■");
    expect(pointSymbol("USER_DEFINED", "COMMUNITY")).toBe("●");
    expect(pointSymbol("CONTENT_DERIVED", "COMMUNITY")).toBe("▲");
  });

  it("renders preset origin and authority separately", async () => {
    render(<PointDirectory />);

    expect(await screen.findByRole("heading", { name: "Go" })).toBeInTheDocument();
    expect(screen.getByText("系统预设")).toBeInTheDocument();
    expect(screen.getByText("寰官方整理")).toBeInTheDocument();
    expect(screen.getByText("3 人绑定")).toBeInTheDocument();
  });

  it("creates a community point with parsed aliases", async () => {
    const created = { ...goPoint, id: "new", slug: "rust-new", name: "Rust", origin: "USER_DEFINED" as const, authority: "COMMUNITY" as const };
    mocks.create.mockResolvedValue({ point: created });
    render(<PointDirectory />);

    fireEvent.change(screen.getByLabelText("规范名称"), { target: { value: "Rust" } });
    fireEvent.change(screen.getByLabelText("别名"), { target: { value: "Rust Lang，铁锈" } });
    fireEvent.click(screen.getByRole("button", { name: "创建" }));

    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith({
      name: "Rust",
      description: "",
      aliases: ["Rust Lang", "铁锈"],
    }));
    expect(await screen.findByText("已创建：")).toBeInTheDocument();
  });

  it("shows a newly bound point with zero initial weight", async () => {
    mocks.mine.mockResolvedValue({
      items: [{
        point: goPoint,
        kind: "SKILL",
        weight: { participation: 0, recognition: 0, composite: 0, state: "UNINITIALIZED" },
        boundAt: "2026-07-15T00:00:00Z",
      }],
    });
    render(<CardPointManager />);

    expect(await screen.findByText("初始权重")).toBeInTheDocument();
    expect(screen.getByText("特长技能 · 参与 0 · 认可 0")).toBeInTheDocument();
  });
});
