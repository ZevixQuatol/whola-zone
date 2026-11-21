import type { Metadata } from "next";
import "./globals.css";

const themeScript = `
  try {
    const saved = localStorage.getItem("huanyu-theme");
    const theme = saved === "light" || saved === "dark"
      ? saved
      : "dark";
    document.documentElement.dataset.theme = theme;
  } catch {}
`;

export const metadata: Metadata = {
  title: {
    default: "寰域",
    template: "%s | 寰域",
  },
  description: "以寰点连接内容、域与人的社区沟通平台",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
