import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContentEditor } from "./content-editor";
import { OwnerDeleteAction } from "./owner-delete-action";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
  me: vi.fn(),
  mine: vi.fn(),
  points: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/contents/new",
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/lib/api/account", () => ({ accountApi: { me: mocks.me } }));
vi.mock("@/lib/api/content", () => ({ contentApi: { create: mocks.create, delete: mocks.delete } }));
vi.mock("@/lib/api/domain", () => ({ domainApi: { mine: mocks.mine } }));
vi.mock("@/lib/api/point", () => ({ pointApi: { search: mocks.points } }));

describe("Content UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mine.mockResolvedValue({ items: [{ id: "domain-1", name: "后端工程" }] });
    mocks.points.mockResolvedValue({
      items: [{ id: "point-1", name: "Go", origin: "SYSTEM_PRESET", authority: "PLATFORM" }],
    });
    mocks.create.mockResolvedValue({ content: { slug: "go-content" } });
    mocks.me.mockResolvedValue({ user: { handle: "writer" }, role: "member" });
  });

  it("publishes Markdown with ownership and selected points", async () => {
    render(<ContentEditor />);
    await screen.findByRole("checkbox", { name: "★ Go" });

    expect(screen.queryByRole("heading", { name: "发布 Markdown 内容" })).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "内容归属" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("标题"), { target: { value: "Go 内容" } });
    fireEvent.change(screen.getByLabelText("选择域"), { target: { value: "domain-1" } });
    fireEvent.change(screen.getByLabelText("Markdown 正文"), { target: { value: "# 第一版" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "★ Go" }));
    fireEvent.click(screen.getByRole("button", { name: "预览" }));
    expect(screen.getByRole("region", { name: "Markdown 预览" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "发布内容" }));

    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith({
      title: "Go 内容",
      bodyMd: "# 第一版",
      domainId: "domain-1",
      pointIds: ["point-1"],
    }));
    expect(mocks.push).toHaveBeenCalledWith("/posts/go-content");
    expect(screen.getByRole("heading", { name: "第一版" })).toBeInTheDocument();
  });

  it("lets the author confirm permanent deletion", async () => {
    mocks.delete.mockImplementation(() => new Promise(() => undefined));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<OwnerDeleteAction author="writer" slug="go-content" />);

    fireEvent.click(await screen.findByRole("button", { name: "删除帖子" }));

    expect(mocks.delete).toHaveBeenCalledWith("go-content");
    expect(screen.getByRole("button", { name: "删除中…" })).toBeDisabled();
  });
});
