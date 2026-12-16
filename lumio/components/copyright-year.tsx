"use client";

import { useEffect, useState } from "react";

// Some pages are built ahead of time, which would freeze the year until the next release.
// Starts from the year the page was built with, then the browser corrects it.
export function CopyrightYear({ built }: { built: number }) {
  const [year, setYear] = useState(built);
  useEffect(() => setYear(new Date().getFullYear()), []);
  return <>{year}</>;
}
