import Link from "next/link";
import { X } from "@phosphor-icons/react/dist/ssr";
import { BrandLink } from "@/components/site/community-shell";
import { SpaceScene } from "./space-scene";

export function AuthLayout({
  children,
  mode = "other",
  open,
  closeHref,
  registerHref = "/register?open=1",
}: {
  children: React.ReactNode;
  mode?: "login" | "register" | "other";
  open?: boolean;
  closeHref?: string;
  registerHref?: string;
}) {
  const formOpen = open ?? (mode === "other");
  const formName = mode === "register" ? "注册" : "登录";

  return (
    <main className="auth-space">
      <SpaceScene />
      <header className="auth-space-header">
        <BrandLink />
        <nav aria-label="账号入口">
          <Link aria-current={formOpen && mode === "login" ? "page" : undefined} href="/login?open=1">登录</Link>
          <Link aria-current={formOpen && mode === "register" ? "page" : undefined} href={registerHref}>注册</Link>
        </nav>
      </header>
      {formOpen ? (
        <section className="auth-space-dialog" aria-label={mode === "register" ? "注册表单" : mode === "login" ? "登录表单" : "账号表单"}>
          <div className="auth-space-panel">
            {mode !== "other" ? (
              <Link aria-label={`关闭${formName}表单`} className="auth-dialog-close" href={closeHref ?? `/${mode}`}>
                <X aria-hidden size={18} />
              </Link>
            ) : null}
            {children}
          </div>
        </section>
      ) : null}
    </main>
  );
}
