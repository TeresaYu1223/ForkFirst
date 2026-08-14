import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ForkFirst — Find your open-source starting point",
  description: "Find open-source projects to fork before building from scratch.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
