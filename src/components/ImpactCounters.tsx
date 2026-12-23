"use client";

import { useEffect, useState } from "react";

interface StatItem {
  label: string;
  value: number;
  suffix?: string;
  sublabel: string;
}

export function ImpactCounters({ stats }: { stats: StatItem[] }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setProgress(1), 0);
      return () => window.clearTimeout(id);
    }
    const start = performance.now();
    const duration = 900;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setProgress(1 - Math.pow(1 - p, 3));
      if (p < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-sm"
        >
          <p className="text-[34px] font-extrabold tracking-[-0.03em] text-[#C8102E] md:text-[40px]">
            {Math.round(s.value * progress).toLocaleString("en-IN")}
            {s.suffix ?? ""}
          </p>
          <p className="mt-1 text-[15px] font-bold text-[#172033]">{s.label}</p>
          <p className="mt-0.5 text-[12px] text-[#64748B]">{s.sublabel}</p>
        </div>
      ))}
    </div>
  );
}
