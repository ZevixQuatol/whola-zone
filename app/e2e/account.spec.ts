import { expect, test } from "@playwright/test";

const adminLogin = process.env.E2E_ADMIN_LOGIN;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

test("Account 与 Point 模块完成受邀用户的桌面端主流程", async ({ page }) => {
  test.skip(!adminLogin || !adminPassword, "需要 E2E_ADMIN_LOGIN 和 E2E_ADMIN_PASSWORD");
  test.setTimeout(120_000);

  const stamp = Date.now().toString(36);
  const email = `e2e-${stamp}@example.com`;
  const phone = `1${Date.now().toString().slice(-10)}`;
  const handle = `e2e_${stamp}`;
  const displayName = `端到端用户 ${stamp}`;
  const password = `account-old-${stamp}`;
  const nextPassword = `account-new-${stamp}`;
  const adminPointName = `公共工程实践 ${stamp}`;
  const userPointName = `个人工程实践 ${stamp}`;

  await login(page, adminLogin!, adminPassword!);
  await page.goto("/admin/points");
  await expect(page.getByRole("heading", { name: "寰点管理" })).toBeVisible();
  await page.getByLabel("规范名称").fill(adminPointName);
  await page.getByLabel("描述").fill("端到端测试录入的公共标准寰点");
  await page.getByLabel("别名").fill(`Public Practice ${stamp}`);
  await page.getByLabel("权威属性").selectOption("PUBLIC_STANDARD");
  await page.getByLabel("来源名称").fill("端到端公共标准");
  await page.getByRole("button", { name: "录入寰点" }).click();
  await expect(page.getByRole("status")).toContainText(`已录入“${adminPointName}”`);

  await page.getByRole("link", { name: "邀请管理" }).click();
  await expect(page.getByRole("heading", { name: "邀请管理" })).toBeVisible();
  await page.getByLabel("可使用次数").fill("1");
  await page.getByLabel("有效天数").fill("7");
  await page.getByRole("button", { name: "创建邀请码" }).click();
  const code = (await page.getByLabel("新邀请码").textContent())?.trim();
  expect(code).toBeTruthy();

  await page.goto(`/register?invite=${encodeURIComponent(code!)}`);
  await page.getByRole("button", { name: "用户名" }).click();
  await page.getByLabel("用户名").fill(handle);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByLabel("确认密码").fill(password);
  await page.getByLabel("昵称").fill(displayName);
  await page.getByRole("button", { name: "创建账号" }).click();
  await expect(page).toHaveURL(/\/settings\/profile$/);

  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("手机号码").fill(phone);
  await page.getByLabel("个人简介").fill("专注 Go、React 与分布式系统");
  await page.getByLabel("所在地区").fill("上海");
  await page.getByRole("button", { name: "保存资料" }).click();
  await expect(page.getByRole("status")).toHaveText("公开资料已更新");

  await page.goto(`/users/${handle}`);
  await expect(page.getByRole("heading", { name: displayName })).toBeVisible();
  await expect(page.getByText("专注 Go、React 与分布式系统")).toBeVisible();

  await page.goto("/settings/card");
  await page.getByLabel("搜索可绑定寰点").fill(adminPointName);
  await page.getByRole("button", { name: "搜索" }).click();
  await expect(page.getByRole("heading", { name: adminPointName })).toBeVisible();
  await page.getByLabel("在名片中的分类").selectOption("SKILL");
  await page.getByRole("button", { name: "加入名片", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("初始权重为 0");

  await page.getByLabel("规范名称").fill(userPointName);
  await page.getByLabel("描述").fill("由普通用户创建并绑定的个人实践寰点");
  await page.getByLabel("别名").fill(`Personal Practice ${stamp}`);
  await page.getByRole("button", { name: "创建并加入名片" }).click();
  await expect(page.getByRole("status")).toContainText(`已创建并绑定“${userPointName}”`);

  await page.goto(`/users/${handle}`);
  await expect(page.getByRole("heading", { name: adminPointName })).toBeVisible();
  await expect(page.getByRole("heading", { name: userPointName })).toBeVisible();

  await page.goto("/points");
  await page.getByLabel("搜索寰点").fill(userPointName);
  await page.getByRole("button", { name: "搜索" }).click();
  await page.getByRole("link", { name: userPointName }).click();
  await expect(page).toHaveURL(/\/points\/[^/]+$/);
  await expect(page.getByRole("heading", { name: userPointName })).toBeVisible();
  const oldPointPath = new URL(page.url()).pathname;
  await page.getByLabel("搜索合并目标").fill(adminPointName);
  await page.getByRole("button", { name: "查找" }).click();
  await page.getByLabel("合并目标", { exact: true }).selectOption({ label: `■ ${adminPointName}` });
  await page.getByLabel("建议原因").fill("两个寰点表达相同的工程实践方向");
  await page.getByRole("button", { name: "提交建议" }).click();
  await expect(page.getByRole("status")).toHaveText("同义合并建议已提交，由寰官方确认。");

  await page.goto("/admin/points");
  await expect(page.getByText("无权执行此操作", { exact: true })).toBeVisible();

  await page.goto("/admin/invites");
  await expect(page.getByText("无权执行此操作", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "创建邀请码" })).not.toBeVisible();

  await page.goto("/notifications");
  await expect(page.getByText("暂时没有系统通知。")).toBeVisible();

  await page.goto("/settings/account");
  await page.getByLabel("当前密码").fill(password);
  await page.getByLabel("新密码").fill(nextPassword);
  await page.getByRole("button", { name: "更新并重新登录" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByRole("link", { name: "登录" }).click();
  await page.getByLabel("用户名/手机号/邮箱").fill(handle);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page.getByText("账号或密码错误", { exact: true })).toBeVisible();
  await page.getByLabel("密码", { exact: true }).fill(nextPassword);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/settings/account");
  await page.getByRole("button", { name: "退出全部设备" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/forgot-password");
  await page.getByLabel("邮箱").fill(email);
  await page.getByRole("button", { name: "发送重置邮件" }).click();
  await expect(page.getByRole("status")).toHaveText("如果账号存在，重置邮件已经发送。");

  await login(page, adminLogin!, adminPassword!);
  await page.goto("/admin/points");
  const merge = page.locator(".merge-row").filter({ hasText: userPointName }).filter({ hasText: adminPointName });
  await expect(merge).toBeVisible();
  await merge.getByRole("button", { name: "确认归一" }).click();
  await expect(page.getByRole("status")).toContainText("用户绑定和别名已迁移");
  await page.goto(oldPointPath);
  await expect(page.getByRole("heading", { name: adminPointName })).toBeVisible();
});

async function login(page: import("@playwright/test").Page, loginName: string, password: string) {
  await page.goto("/login");
  await page.getByRole("link", { name: "登录" }).click();
  await page.getByLabel("用户名/手机号/邮箱").fill(loginName);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/$/);
}
