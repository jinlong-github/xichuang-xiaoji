import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "我们的时光集 · longlong & jingjing",
  description: "从相遇开始，收藏两个人的每一天。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
