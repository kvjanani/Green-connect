import type { Metadata } from "next";
import "./globals.css";
import { ThemeAndToastProvider } from "@/components/ThemeAndToastProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "GreenConnect — AI Environmental Issue & Smart Resolution Platform",
  description:
    "AI-powered community environmental issue detection, geospatial hotspot radar, and verified civic resolution management.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[#f4f7f5] text-slate-900 dark:bg-[#07110d] dark:text-slate-100 transition-colors duration-300">
        <ThemeAndToastProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
        </ThemeAndToastProvider>
      </body>
    </html>
  );
}
