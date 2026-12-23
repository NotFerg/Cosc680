import { useEffect } from "react";

export default function useAutoRefresh(refresh, intervalMs, enabled = true) {
  useEffect(() => {
    // If automatic refreshing do nothing
    if (!enabled) return;

    //Scheduler of refresh
    const timer = setTimeout(() => {
      refresh();
    }, intervalMs);

    //cancel refresh on depenndencie or component unmount
    return () => {
      clearTimeout(timer);
    };
  }, [refresh, intervalMs, enabled]);
}
