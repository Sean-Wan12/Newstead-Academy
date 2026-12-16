"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Which link is open. Moves as soon as one is pressed, not when the next page arrives.
export function useHere() {
  const path = usePathname();
  const [pressed, setPressed] = useState<string | null>(null);
  useEffect(() => setPressed(null), [path]);

  const press = (href: string) => (e: React.MouseEvent) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && href !== path) setPressed(href);
  };
  return { path, here: pressed ?? path, press };
}
