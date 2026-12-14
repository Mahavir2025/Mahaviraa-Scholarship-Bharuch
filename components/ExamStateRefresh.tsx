"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ExamStamp } from "../lib/server/exam-experience.mjs";

const retryDelay = 30_000;

export default function ExamStateRefresh({
  revision,
  checkAfterMs,
}: ExamStamp) {
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let checking = false;

    function schedule(delay: number) {
      window.clearTimeout(timer);
      if (!document.hidden && !controller.signal.aborted)
        timer = window.setTimeout(check, delay);
    }

    async function check() {
      window.clearTimeout(timer);
      if (document.hidden || checking || controller.signal.aborted) return;
      checking = true;
      let delay = retryDelay;
      try {
        const response = await fetch("/api/exam-state", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const latest: ExamStamp = await response.json();
        if (controller.signal.aborted) return;
        if (latest.revision !== revision) router.refresh();
        else delay = latest.checkAfterMs;
      } catch {
        // A temporary network failure can be retried without disturbing the current page.
      } finally {
        checking = false;
        schedule(delay);
      }
    }

    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void check();
    }

    schedule(checkAfterMs);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [router, revision, checkAfterMs]);

  return null;
}
