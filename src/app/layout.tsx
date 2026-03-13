import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "Knowledge Graph",
  description: "Interactive force-directed knowledge graph for tracking progress",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" data-theme="light" className={cn("font-sans", geist.variable)}>
      <body>{children}</body>
    </html>
  );
}
