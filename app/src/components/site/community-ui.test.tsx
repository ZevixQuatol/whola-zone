import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommunityFeed, HomeRail, HomeSearch, HomeToolbar, PublishAction } from "./community-feed";
import { CommunityShell } from "./community-shell";
import { DomainDirectory } from "./domain-directory";

const domainMocks = vi.hoisted(() => ({
  list: vi.fn(),
  mine: vi.fn(),
  create: vi.fn(),
  join: vi.fn(),
  leave: vi.fn(),
}));
const pointMocks = vi.hoisted(() => ({ search: vi.fn() }));
const contentMocks = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("@/lib/api/domain", () => ({ domainApi: domainMocks }));
vi.mock("@/lib/api/point", () => ({ pointApi: pointMocks }));
vi.mock("@/lib/api/content", () => ({ contentApi: contentMocks }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/points",
}));

describe("Community UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const points = [
      { id: "point-go", slug: "go", name: "Go", description: "", origin: "SYSTEM_PRESET", authority: "PLATFORM", state: "ACTIVE", boundCount: 12, createdAt: "2026-07-29T00:00:00Z" },
      { id: "point-gin", slug: "gin", name: "Gin", description: "", origin: "USER_DEFINED", authority: "COMMUNITY", state: "ACTIVE", boundCount: 8, createdAt: "2026-07-29T00:00:00Z" },
    ];
    const domain = {
      id: "domain-backend",
      slug: "backend",
      name: "后端工程",
      description: "服务端开发与工程实践",
      memberCount: 2,
      seedPoints: points,
      createdAt: "2026-07-29T00:00:00Z",
    };
    pointMocks.search.mockResolvedValue({ items: points });
    domainMocks.list.mockResolvedValue({ items: [domain] });
    domainMocks.mine.mockResolvedValue({ items: [] });
    domainMocks.create.mockResolvedValue({ domain: { ...domain, id: "domain-new", name: "Go 工程" } });
    domainMocks.join.mockResolvedValue(undefined);
    domainMocks.leave.mockResolvedValue(undefined);
    contentMocks.list.mockResolvedValue({
      items: Array.from({ length: 10 }, (_, index) => ({
        id: `content-${index}`,
        slug: index === 0 ? "gin-module-boundaries" : `content-${index}`,
        title: index === 0 ? "Gin 项目如何划分模块" : `内容 ${index + 1}`,
        bodyMd: "正文",
        summary: "讨论模块边界与工程实践。",
        author: { id: "user-1", handle: "dev", name: "开发者" },
        domain: { id: "domain-backend", slug: "backend", name: "后端工程" },
        reviewStatus: "APPROVED",
        reviewedAt: "2026-07-29T08:00:00Z",
        replyCount: index,
        points,
        createdAt: "2026-07-29T08:00:00Z",
        updatedAt: "2026-07-29T08:00:00Z",
      })),
    });
  });

  it("keeps the primary community destinations in the left navigation", () => {
    document.documentElement.dataset.theme = "dark";
    render(<CommunityShell authLookup={false}><p>内容</p></CommunityShell>);

    const nav = screen.getByRole("navigation", { name: "主导航" });
    expect(Array.from(nav.querySelectorAll("a"), (item) => item.textContent)).toEqual(["寰", "域", "点"]);
    expect(screen.getByRole("link", { name: "点" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "个人中心" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "用户导航" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "切换到浅色主题" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  it("shows the content API feed with progressive loading", async () => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => undefined);
    render(<CommunityShell authAction={<PublishAction />} authLookup={false} sidebarContent={<HomeRail />} toolbar={<HomeToolbar />} toolbarTail={<HomeSearch />}><CommunityFeed /></CommunityShell>);

    expect(screen.queryByRole("heading", { name: "正在发生" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "发布内容" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "最新" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关注" }));
    expect(alert).toHaveBeenCalledWith("关注内容开发中");
    expect(screen.getByRole("link", { name: "登录" })).toHaveClass("toolbar-avatar");
    expect(screen.getByRole("link", { name: "登录" }).querySelector(".user-icon-guest")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "此刻关注" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "活跃的域" })).not.toBeInTheDocument();
    expect(screen.queryByText("内容界面预览")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(4));
    expect(screen.getByRole("status")).toHaveTextContent("已加载 4 / 10，继续滚动加载更多");
    expect(screen.getByRole("link", { name: /Gin 项目如何划分模块/ })).toHaveAttribute("href", "/posts/gin-module-boundaries");
    expect(screen.getAllByText("★ Go").length).toBeGreaterThan(0);
    expect(screen.getAllByText("■ 数学").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "查看所有域" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "后端工程" }).some((item) => item.classList.contains("domain-tag"))).toBe(true);
    expect(screen.getAllByRole("button", { name: "评分 0" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("#Go")).not.toBeInTheDocument();
    alert.mockRestore();
  });

  it("creates domains from seed points and manages membership", async () => {
    render(<DomainDirectory />);

    expect(screen.getByRole("heading", { name: "找到一群人，持续讨论同一件事。" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "后端工程" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "加入域" }));
    await waitFor(() => expect(domainMocks.join).toHaveBeenCalledWith("domain-backend"));
    expect(screen.getByText("3 位成员")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("名称"), { target: { value: "Go 工程" } });
    fireEvent.change(screen.getByLabelText("描述"), { target: { value: "Go 服务开发" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "★ Go" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "● Gin" }));
    fireEvent.click(screen.getByRole("button", { name: "创建域" }));
    await waitFor(() => expect(domainMocks.create).toHaveBeenCalledWith({
      name: "Go 工程",
      description: "Go 服务开发",
      seedPointIds: ["point-go", "point-gin"],
    }));
    expect(await screen.findByRole("heading", { name: "Go 工程" })).toBeInTheDocument();
  });
});
