import { expect, test, type Page } from "@playwright/test";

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
const contents = Array.from({ length: 10 }, (_, index) => ({
  id: `content-${index}`,
  slug: index === 0 ? "内容发布测试-d20978ea" : `content-${index}`,
  title: index === 0 ? "Gin 项目如何划分模块" : `内容 ${index + 1}`,
  bodyMd: "# Markdown 正文\n\n这是发布后不可修改的 Markdown 正文。",
  summary: "讨论模块边界与工程实践。",
  author: { id: "user-dev", handle: "dev", name: "开发者" },
  domain,
  reviewStatus: "APPROVED",
  reviewedAt: "2026-07-29T08:00:00Z",
  replyCount: index === 0 ? 1 : index,
  points,
  createdAt: "2026-07-29T08:00:00Z",
  updatedAt: "2026-07-29T09:00:00Z",
}));
const reply = {
  ...contents[0],
  id: "reply-1",
  slug: "reply-1",
  title: "",
  bodyMd: "回复也支持 **Markdown**。",
  summary: "回复也支持 Markdown。",
  parentId: contents[0].id,
  author: { id: "user-reply", handle: "reply_user", name: "回复者" },
  points: [],
  replyCount: 0,
};

async function mockContentRoutes(page: Page, onDelete?: () => void) {
  await page.route("**/api/v1/contents**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("%25")) {
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ code: "CONTENT_NOT_FOUND", message: "内容不存在", retryable: false }) });
    }
    if (route.request().method() === "DELETE") {
      onDelete?.();
      return route.fulfill({ status: 204 });
    }
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ reply }) });
    }
    if (url.pathname.endsWith("/replies")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [reply] }) });
    }
    if (url.pathname !== "/api/v1/contents") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(contents[0]) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: contents }) });
  });
}

test("社区壳层提供内容首页、寰点和域的统一导航", async ({ page }) => {
  await page.route("**/api/v1/account/me", (route) => route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ code: "UNAUTHENTICATED", message: "未登录", retryable: false }),
  }));
  await mockContentRoutes(page);
  await page.route("**/api/v1/points?*", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ items: points }),
  }));
  await page.route("**/api/v1/account/domains", (route) => route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ code: "UNAUTHENTICATED", message: "未登录", retryable: false }),
  }));
  await page.route("**/api/v1/domains**", (route) => route.fulfill({
    status: route.request().method() === "GET" ? 200 : 401,
    contentType: "application/json",
    body: route.request().method() === "GET"
      ? JSON.stringify({ items: [domain] })
      : JSON.stringify({ code: "UNAUTHENTICATED", message: "未登录", retryable: false }),
  }));
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "正在发生" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "用户导航" })).toHaveCount(0);
  const navLinks = page.getByRole("navigation", { name: "主导航" }).getByRole("link");
  await expect(navLinks).toHaveText(["寰", "域", "点"]);
  await expect(page.getByRole("link", { name: "寰", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: /Gin 项目如何划分模块/ })).toBeVisible();
  const feedPosts = page.locator(".feed-list > .post");
  await expect.poll(() => feedPosts.count()).toBeLessThan(10);
  await expect.poll(() => page.locator(".feed-list").evaluate((feed) => feed.scrollHeight > feed.clientHeight)).toBe(true);
  const scrollState = await page.evaluate(() => {
    const root = document.scrollingElement!;
    const feed = document.querySelector<HTMLElement>(".feed-list")!;
    return {
      pageFixed: root.scrollHeight === root.clientHeight,
      feedScrollable: feed.scrollHeight > feed.clientHeight,
    };
  });
  expect(scrollState).toEqual({ pageFixed: true, feedScrollable: true });
  await page.locator(".feed-list").evaluate((feed) => { feed.scrollTop = feed.scrollHeight; });
  await expect.poll(() => page.locator(".feed-list").evaluate((feed) => feed.scrollTop)).toBeGreaterThan(0);
  await expect(feedPosts).toHaveCount(10);
  await expect(page.getByRole("status")).toHaveText("已加载全部 10 条内容");
  await expect(page.locator(".domain-tag", { hasText: "后端工程" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "评分 0" }).first()).toBeVisible();

  const theme = page.getByRole("button", { name: /切换到.+主题/ });
  const account = page.getByRole("link", { name: "登录" });
  const themeBox = await theme.boundingBox();
  const accountBox = await account.boundingBox();
  const search = page.locator(".feed-search");
  const searchBox = await search.boundingBox();
  const titleBox = await page.getByRole("heading", { name: /Gin 项目如何划分模块/ }).boundingBox();
  const firstPost = page.locator(".post").first();
  const domainBox = await firstPost.locator(".domain-tag").boundingBox();
  const pointsBox = await firstPost.locator(".post-points").boundingBox();
  const publisherBox = await firstPost.locator(".post-publisher").boundingBox();
  const timeBox = await firstPost.locator("time").boundingBox();
  const replyBox = await firstPost.getByRole("link", { name: "回复 1" }).boundingBox();
  expect(searchBox?.x).toBeGreaterThan(titleBox?.x ?? 0);
  expect(searchBox?.x).toBeLessThan(themeBox?.x ?? 0);
  expect(themeBox?.x).toBeLessThan(accountBox?.x ?? 0);
  await expect(page.getByRole("link", { name: "发布内容" })).toHaveCount(0);
  await expect(page.locator(".toolbar-divider")).toHaveCount(0);
  await expect(account).toHaveText("");
  await expect(account.locator(".user-icon-guest")).toBeVisible();
  await expect(theme).toHaveCSS("border-top-width", "0px");
  await expect(page.getByRole("link", { name: "最新" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "查看所有域" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  expect(domainBox?.x).toBeGreaterThan(titleBox?.x ?? 0);
  expect(domainBox?.y).toBeLessThan((titleBox?.y ?? 0) + (titleBox?.height ?? 0));
  expect(pointsBox?.x).toBeGreaterThan(publisherBox?.x ?? 0);
  expect(pointsBox?.x).toBeLessThan(replyBox?.x ?? 0);
  expect(timeBox?.x).toBeLessThan(replyBox?.x ?? 0);
  await page.locator(".feed-search label").click();
  await expect.poll(async () => (await search.boundingBox())?.width ?? 0).toBeGreaterThan(200);

  const sidebar = page.locator(".community-sidebar");
  const box = await sidebar.boundingBox();
  expect(box?.x).toBeGreaterThan(20);
  const railSections = page.locator(".sidebar-discovery .rail-section");
  const pointRailBox = await railSections.nth(0).boundingBox();
  const domainRailBox = await railSections.nth(1).boundingBox();
  expect(Math.abs((pointRailBox?.height ?? 0) - (domainRailBox?.height ?? 0))).toBeLessThan(2);

  await page.getByRole("link", { name: "域", exact: true }).click();
  await expect(page).toHaveURL(/\/domains$/);
  await expect(page.getByRole("heading", { name: "找到一群人，持续讨论同一件事。" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "后端工程" })).toBeVisible();
  await expect(page.getByText("2 位成员")).toBeVisible();
  await page.getByRole("button", { name: "加入域" }).click();
  await expect(page.locator(".form-error")).toContainText("登录后才能完成此操作");
  await expect(page.getByRole("link", { name: "前往登录" })).toBeVisible();
  await expect(page).toHaveURL(/\/domains$/);

  await page.getByRole("link", { name: "点", exact: true }).click();
  await expect(page).toHaveURL(/\/points$/);
  await expect(page.getByRole("heading", { name: "从一个寰点出发，找到同类与新的方向。" })).toBeVisible();
});

test("帖子列表可以进入完整详情页", async ({ page }) => {
  await page.route("**/api/v1/account/me", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      role: "member",
      user: { handle: "dev", email: "", phone: "", displayName: "开发者", bio: "", location: "", createdAt: "2026-07-25T00:00:00Z" },
    }),
  }));
  let deleted = false;
  await mockContentRoutes(page, () => { deleted = true; });
  await page.goto("/");

  await page.getByRole("link", { name: /Gin 项目如何划分模块/ }).click();
  await expect(page).toHaveURL(/\/posts\/%E5%86%85%E5%AE%B9%E5%8F%91%E5%B8%83%E6%B5%8B%E8%AF%95-d20978ea$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1, name: /Gin 项目如何划分模块/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "帖子正文" })).toContainText("这是发布后不可修改的 Markdown 正文");
  await expect(page.getByRole("link", { name: "后端工程" })).toBeVisible();
  await expect(page.getByRole("link", { name: "★ Go" })).toBeVisible();
  await expect(page.getByText(/审核通过/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "讨论" })).toBeVisible();
  await expect(page.locator(".reply")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "发布回复" })).toBeVisible();
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight > document.scrollingElement!.clientHeight)).toBe(true);

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "删除帖子" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(deleted).toBe(true);
});

test("发布页固定顶栏并使用左侧归属选择和编辑器工作区", async ({ page }) => {
  await page.route("**/api/v1/account/me", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      role: "member",
      user: { handle: "dev", email: "", phone: "", displayName: "开发者", bio: "", location: "", createdAt: "2026-07-25T00:00:00Z" },
    }),
  }));
  await page.route("**/api/v1/account/domains", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ items: [domain] }),
  }));
  await page.route("**/api/v1/points?*", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ items: points }),
  }));
  await page.goto("/contents/new");

  await expect(page.getByRole("heading", { name: "发布 Markdown 内容" })).toHaveCount(0);
  const options = page.getByRole("complementary", { name: "内容归属" });
  const workspace = page.locator(".content-editor-workspace");
  await expect(options).toBeVisible();
  await expect(page.locator(".community-sidebar .content-editor-options")).toBeVisible();
  await expect(page.getByLabel("选择域")).toHaveValue("");
  await expect(page.getByLabel("Markdown 正文")).toBeVisible();
  await expect(page.locator(".markdown-editor-toolbar")).toBeVisible();
  await expect(page.locator(".markdown-editor-status")).toContainText("发布后不能修改");

  const optionsBox = await options.boundingBox();
  const workspaceBox = await workspace.boundingBox();
  expect(optionsBox?.x).toBeLessThan(workspaceBox?.x ?? 0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight === document.scrollingElement!.clientHeight)).toBe(true);

  await page.getByLabel("Markdown 正文").fill("# 编辑器预览");
  await page.getByRole("button", { name: "预览" }).click();
  await expect(page.getByRole("region", { name: "Markdown 预览" })).toContainText("编辑器预览");
});

test("登录与注册表单显示在可交互的寰点太空场景中央", async ({ page }) => {
  await page.goto("/login");

  await expect(page.locator(".auth-space")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator("canvas.space-canvas")).toBeVisible();
  await expect(page.locator(".space-point-label")).toHaveCount(15);
  await expect(page.locator(".space-point-label strong").first()).toHaveText("Go");
  await expect(page.locator(".space-point-label span").first()).toHaveText("★ 2,384");
  await expect(page.getByLabel("15 个寰点", { exact: true })).toHaveText("★ ■ ▲ ● 15");
  await expect(page.getByLabel("24,700 次用户绑定", { exact: true })).toHaveText("24,700");
  await expect(page.getByText("拖动旋转 · 滚轮缩放 · 悬停查看")).toHaveCount(0);
  await expect(page.locator(".auth-space-panel")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "登录" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "注册" })).toBeVisible();

  const canvas = page.locator("canvas.space-canvas");
  await canvas.hover();
  await page.mouse.wheel(0, 10_000);
  await canvas.dispatchEvent("pointerleave");
  await expect(page.locator(".space-point-label:not([hidden])")).toHaveCount(0);
  await page.mouse.wheel(0, -10_000);
  await expect(page.locator(".space-point-label:not([hidden])")).toHaveCount(15);

  await page.getByRole("link", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/login\?open=1$/);
  await expect(page.getByRole("heading", { name: "登录" })).toBeVisible();
  await expect(page.getByRole("link", { name: "登录", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "关闭登录表单" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator(".auth-space-panel")).toHaveCount(0);
  await page.getByRole("link", { name: "登录" }).click();
  const pageBox = await page.locator(".auth-space").boundingBox();
  const panelBox = await page.locator(".auth-space-panel").boundingBox();
  expect(pageBox).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  expect(Math.abs((panelBox?.x ?? 0) + (panelBox?.width ?? 0) / 2 - 720)).toBeLessThan(2);
  expect(Math.abs((panelBox?.y ?? 0) + (panelBox?.height ?? 0) / 2 - 450)).toBeLessThan(2);

  await page.getByRole("link", { name: "注册" }).click();
  await expect(page).toHaveURL(/\/register\?open=1$/);
  await expect(page.getByRole("heading", { name: "注册" })).toBeVisible();
  await expect(page.getByRole("link", { name: "注册", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("邀请码（选填）")).not.toHaveAttribute("required");
  await page.getByRole("link", { name: "关闭注册表单" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.locator(".auth-space-panel")).toHaveCount(0);
});

test("已登录用户图标打开账号菜单并可退出登录", async ({ page }) => {
  let signedIn = true;
  await page.route("**/api/v1/account/me", (route) => route.fulfill(signedIn ? {
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      role: "member",
      user: { handle: "dev", email: "", phone: "", displayName: "开发者", bio: "", location: "", createdAt: "2026-07-25T00:00:00Z" },
    }),
  } : {
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ code: "UNAUTHENTICATED", message: "未登录", retryable: false }),
  }));
  let logoutMethod = "";
  await page.route("**/api/v1/account/logout", (route) => {
    logoutMethod = route.request().method();
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await mockContentRoutes(page);
  await page.goto("/");

  const publish = page.getByRole("link", { name: "发布内容" });
  const publishBox = await publish.boundingBox();
  const dividerBox = await page.locator(".toolbar-divider").boundingBox();
  const recommendedBox = await page.getByText("推荐", { exact: true }).boundingBox();
  const searchBox = await page.locator(".feed-search").boundingBox();
  expect(recommendedBox?.x).toBeLessThan(publishBox?.x ?? 0);
  expect(publishBox?.x).toBeLessThan(dividerBox?.x ?? 0);
  expect(dividerBox?.x).toBeLessThan(searchBox?.x ?? 0);

  const menu = page.getByLabel("用户菜单", { exact: true });
  await expect(menu.locator(".user-icon-auth")).toBeVisible();
  await expect(page.locator(".user-icon-guest")).toHaveCount(0);
  await menu.click();
  await expect(page.getByRole("button", { name: "多账号切换" })).toBeVisible();
  await expect(page.getByRole("link", { name: "个人中心" })).toHaveAttribute("href", "/settings/profile");
  await expect(page.getByRole("link", { name: "消息" })).toHaveAttribute("href", "/notifications");

  let notice = "";
  page.once("dialog", async (dialog) => {
    notice = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "多账号切换" }).click();
  expect(notice).toBe("多账号切换开发中");
  await expect(page).toHaveURL(/\/$/);

  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "退出登录" }).click();
  await reloaded;
  expect(logoutMethod).toBe("POST");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "登录" }).locator(".user-icon-guest")).toBeVisible();
  await expect(page.locator(".user-icon-auth")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "发布内容" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Gin 项目如何划分模块/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "★ Go" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "后端工程" }).first()).toBeVisible();
});
