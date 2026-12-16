import type { Metadata } from "next";
import "./globals.css";
import { ProgressSync } from "./progress-sync";

export const metadata: Metadata = {
  title: "Inglês com música",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <ProgressSync />
      </body>
    </html>
  );
}
