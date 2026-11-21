import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthLayout } from "./auth-layout";
import { LoginForm } from "./login-form";
import { RegisterForm } from "./register-form";
import { pointDiameter } from "./space-scene";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("Auth UI", () => {
  it("sizes points from their user count", () => {
    expect(pointDiameter(999)).toBe(10);
    expect(pointDiameter(1000)).toBe(12);
    expect(pointDiameter(1999)).toBe(12);
    expect(pointDiameter(3126)).toBe(16);
  });

  it("keeps the login form focused on its fields", () => {
    render(<AuthLayout mode="login" open><LoginForm /></AuthLayout>);

    expect(screen.queryByRole("heading", { name: "登录寰域" })).not.toBeInTheDocument();
    expect(screen.queryByText("继续维护你的新时代名片，进入已经加入的域。")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "返回社区首页" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "登录" })).toBeInTheDocument();
    expect(screen.getByLabelText("用户名/手机号/邮箱")).toBeRequired();
    expect(screen.getByRole("link", { name: "注册" })).toHaveAttribute("href", "/register?open=1");
    expect(screen.getByRole("link", { name: "登录" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "关闭登录表单" })).toHaveAttribute("href", "/login");

    const password = screen.getByLabelText("密码");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "显示密码" }));
    expect(password).toHaveAttribute("type", "text");
  });

  it("allows registration without an invitation code", () => {
    render(<RegisterForm />);

    expect(screen.getByRole("heading", { name: "注册" })).toBeInTheDocument();
    expect(screen.queryByText("账号建立后，你可以添加寰点并逐步形成自己的可信名片。")).not.toBeInTheDocument();
    expect(screen.getByLabelText("邀请码（选填）")).not.toBeRequired();
    expect(screen.getByLabelText("邮箱")).toBeRequired();
    expect(screen.getByLabelText("确认密码")).toBeRequired();
    expect(screen.getByLabelText("昵称")).toBeRequired();

    fireEvent.click(screen.getByRole("button", { name: "手机号码" }));
    expect(screen.getByLabelText("手机号码")).toHaveAttribute("type", "tel");

    fireEvent.change(screen.getByLabelText("手机号码"), { target: { value: "13800138000" } });
    fireEvent.change(screen.getByLabelText("密码"), { target: { value: "long-enough-password" } });
    fireEvent.change(screen.getByLabelText("确认密码"), { target: { value: "different-password" } });
    fireEvent.change(screen.getByLabelText("昵称"), { target: { value: "林屿" } });
    fireEvent.click(screen.getByRole("button", { name: "创建账号" }));
    expect(screen.getByRole("alert")).toHaveTextContent("两次输入的密码不一致");
  });

  it("places the brand, account entries and point statistics over the space scene", () => {
    const { container } = render(<AuthLayout mode="login"><LoginForm /></AuthLayout>);

    expect(container.querySelector(".auth-space-header .brand-lockup")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /交互式寰点星图/ })).toBeInTheDocument();
    expect(screen.getByLabelText("15 个寰点", { selector: "strong" })).toHaveTextContent("★ ■ ▲ ● 15");
    expect(screen.getByLabelText("24,700 次用户绑定", { selector: ".space-stats span" })).toHaveTextContent("24,700");
    expect(screen.queryByText("拖动旋转 · 滚轮缩放 · 悬停查看")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "登录" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "登录" })).toHaveAttribute("href", "/login?open=1");
  });
});
