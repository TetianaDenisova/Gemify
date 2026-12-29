import { useCallback, useEffect, useRef, useState } from "react";

import { getSetting, setSetting } from "@/db";

const WEEK_CHART_STYLE_KEY = "progress.weekChartStyle";

/** `bars`: each day's plan and done. `path`: running totals over the week. */
export type WeekChartStyle = "bars" | "path";

/** Which chart the Progress week is drawn as, remembered on this device. */
export function useWeekChartStyle() {
  const [chartStyle, setChartStyle] = useState<WeekChartStyle>("path");
  const chosen = useRef(false);

  useEffect(() => {
    let active = true;
    getSetting(WEEK_CHART_STYLE_KEY)
      .then((value) => {
        // A tap that beat the read wins over the stored choice.
        if (!active || chosen.current) return;
        if (value === "bars" || value === "path") setChartStyle(value);
      })
      .catch((error) => console.warn("Could not load the chart style", error));
    return () => {
      active = false;
    };
  }, []);

  const updateChartStyle = useCallback((value: WeekChartStyle) => {
    chosen.current = true;
    setChartStyle(value);
    // Not worth interrupting for: the switch still works for this visit.
    setSetting(WEEK_CHART_STYLE_KEY, value).catch((error) =>
      console.warn("Could not save the chart style", error),
    );
  }, []);

  return { chartStyle, updateChartStyle };
}
