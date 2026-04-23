"use client";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useEffect, useState, useCallback } from "react";

export interface TrackerSummary {
  id: string;
  month: number;
  year: number;
  preparedBy: string;
  total: number;
  completed: number;
  inProgress: number;
}

export function useSelectedTracker() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [trackers, setTrackers] = useState<TrackerSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const trackerId = searchParams.get("tid") ?? "";
  const selectedMonth = searchParams.get("month") ? Number(searchParams.get("month")) : null;
  const selectedYear = searchParams.get("year") ? Number(searchParams.get("year")) : null;

  const navigate = useCallback((params: Record<string, string>) => {
    const p = new URLSearchParams(searchParams.toString());
    Object.entries(params).forEach(([k, v]) => p.set(k, v));
    router.push(`${pathname}?${p.toString()}`);
  }, [searchParams, router, pathname]);

  const setTrackerId = useCallback((id: string) => navigate({ tid: id }), [navigate]);

  const loadTrackers = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/trackers");
    const data: TrackerSummary[] = await res.json();
    setTrackers(data);

    // Auto-select: prefer match for selected month/year, else most recent
    if (data.length > 0) {
      const match = selectedMonth && selectedYear
        ? data.find(t => t.month === selectedMonth && t.year === selectedYear)
        : null;
      const target = match ?? data[0];
      if (!trackerId || !data.find(t => t.id === trackerId)) {
        navigate({ tid: target.id, month: String(target.month), year: String(target.year) });
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadTrackers(); }, []);

  const currentTracker = trackers.find(t => t.id === trackerId) ?? null;

  return { trackerId, setTrackerId, trackers, currentTracker, loading, reload: loadTrackers, navigate };
}
