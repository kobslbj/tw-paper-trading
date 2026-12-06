"use client";

import {
  AreaSeries,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  type ISeriesApi,
  LineSeries,
  LineStyle,
  type SeriesType,
} from "lightweight-charts";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatNumber, type NumberStyle } from "@/lib/format";

/** Names of the --chart-* colours in app/globals.css. */
export type ChartColor =
  | "strategy"
  | "benchmark"
  | "up"
  | "down"
  | "signal"
  | "muted";

export type ChartPoint = {
  /** YYYY-MM-DD */
  time: string;
  value: number;
  /** Overrides the series colour for this one bar. */
  color?: ChartColor;
};

export type ChartMarker = {
  time: string;
  text: string;
  color: ChartColor;
  side: "above" | "below";
};

/**
 * One line, area or set of bars. A server component builds this plain object
 * and passes it down, so this file is the only one that talks to the chart library.
 */
export type ChartSeries = {
  name: string;
  kind: "line" | "area" | "histogram";
  color: ChartColor;
  /** How values are written on the axis and in the legend. */
  style: NumberStyle;
  data: ChartPoint[];
  /** 0 is the upper pane, 1 the lower pane. */
  pane?: 0 | 1;
  dashed?: boolean;
  markers?: ChartMarker[];
  /** A horizontal dashed line, for example the 2× threshold. */
  threshold?: { value: number; label: string };
};

const SMALLEST_STEP: Record<NumberStyle, number> = {
  money: 1,
  percent: 0.0001,
  ratio: 0.01,
  price: 0.01,
};

/** With this few points a line is hard to see, so each point also gets a dot. */
const SHOW_DOTS_BELOW = 8;

function subscribeToThemeClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

/** The class on <html>. It changes when the theme toggle is clicked. */
function useThemeClass() {
  return useSyncExternalStore(
    subscribeToThemeClass,
    () => document.documentElement.className,
    () => "",
  );
}

type Hover = { time: string; values: (number | undefined)[] };

export function TimeChart({
  series,
  height,
  lowerPaneHeight,
}: {
  series: ChartSeries[];
  height: number;
  lowerPaneHeight?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const themeClass = useThemeClass();
  const [hover, setHover] = useState<Hover | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: themeClass is not read, but the --chart-* colours change with it, so the chart is rebuilt.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const css = getComputedStyle(container);
    const color = (name: ChartColor | "text" | "grid") =>
      css.getPropertyValue(`--chart-${name}`).trim();

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: color("text"),
        fontFamily: css.getPropertyValue("--font-geist-sans") || "sans-serif",
        fontSize: 11,
        panes: { separatorColor: color("grid"), enableResize: false },
      },
      grid: {
        vertLines: { color: color("grid") },
        horzLines: { color: color("grid") },
      },
      localization: { locale: "zh-TW", dateFormat: "yyyy-MM-dd" },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      // The mouse wheel scrolls the page. Drag the chart to move it.
      handleScroll: { mouseWheel: false },
      handleScale: { mouseWheel: false },
    });

    const apis = series.map((item) => {
      const shared = {
        priceFormat: {
          type: "custom" as const,
          minMove: SMALLEST_STEP[item.style],
          formatter: (value: number) => formatNumber(value, item.style),
        },
        priceLineVisible: false,
        lastValueVisible: item.kind !== "histogram",
      };
      const line = {
        ...shared,
        lineWidth: 2 as const,
        lineStyle: item.dashed ? LineStyle.Dashed : LineStyle.Solid,
        pointMarkersVisible: item.data.length < SHOW_DOTS_BELOW,
      };
      const data = item.data.map((point) => ({
        time: point.time,
        value: point.value,
        ...(point.color && { color: color(point.color) }),
      }));
      const pane = item.pane ?? 0;

      let api: ISeriesApi<SeriesType>;
      if (item.kind === "histogram") {
        api = chart.addSeries(
          HistogramSeries,
          { ...shared, color: color(item.color) },
          pane,
        );
      } else if (item.kind === "area") {
        api = chart.addSeries(
          AreaSeries,
          {
            ...line,
            lineColor: color(item.color),
            topColor: `${color(item.color)}08`,
            bottomColor: `${color(item.color)}40`,
          },
          pane,
        );
      } else {
        api = chart.addSeries(
          LineSeries,
          { ...line, color: color(item.color) },
          pane,
        );
      }
      api.setData(data);

      if (item.markers && item.markers.length > 0) {
        createSeriesMarkers(
          api,
          item.markers.map((marker) => ({
            time: marker.time,
            text: marker.text,
            color: color(marker.color),
            position: marker.side === "above" ? "aboveBar" : "belowBar",
            shape: marker.side === "above" ? "arrowDown" : "arrowUp",
          })),
        );
      }
      if (item.threshold) {
        api.createPriceLine({
          price: item.threshold.value,
          title: item.threshold.label,
          color: color("signal"),
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
        });
      }
      return api;
    });

    if (lowerPaneHeight !== undefined) {
      chart.panes()[1]?.setHeight(lowerPaneHeight);
    }
    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (param.time === undefined) {
        setHover(null);
        return;
      }
      setHover({
        time: String(param.time),
        values: apis.map((api) => {
          const point = param.seriesData.get(api);
          return point !== undefined && "value" in point
            ? point.value
            : undefined;
        }),
      });
    });

    return () => chart.remove();
  }, [series, lowerPaneHeight, themeClass]);

  const lastTime = series
    .map((item) => item.data.at(-1)?.time)
    .filter((time) => time !== undefined)
    .sort()
    .at(-1);

  return (
    <div>
      <div className="num flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pt-2.5 text-xs">
        <span className="text-muted-foreground">{hover?.time ?? lastTime}</span>
        {series.map((item, i) => {
          const value = hover ? hover.values[i] : item.data.at(-1)?.value;
          return (
            <span key={item.name} className="flex items-center gap-1.5">
              <span
                className="inline-block size-2 rounded-[2px]"
                style={{ background: `var(--chart-${item.color})` }}
              />
              <span className="font-sans text-muted-foreground">
                {item.name}
              </span>
              <span>
                {value === undefined ? "—" : formatNumber(value, item.style)}
              </span>
            </span>
          );
        })}
      </div>
      <div ref={containerRef} style={{ height }} />
    </div>
  );
}
