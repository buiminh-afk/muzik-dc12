"use client";

import { ThemeProvider } from "@/components/ThemeContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div className="min-h-dvh bg-canvas text-ink-primary antialiased">
        {children}
      </div>
    </ThemeProvider>
  );
}
