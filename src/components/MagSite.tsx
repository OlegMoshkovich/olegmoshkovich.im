"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import page1 from "@/data/page1.widgets.json";
import page2 from "@/data/page2.widgets.json";
import { SlideshowWidget } from "@/components/SlideshowWidget";
import { TextWidget } from "@/components/TextWidget";
import {
  DESKTOP_PAGE_HEIGHTS,
  DESKTOP_WIDTH,
  PHONE_BREAKPOINT,
  PHONE_PAGE_HEIGHTS,
  PHONE_WIDTH,
  hexToRgba,
  resolveWidget,
  type MagWidget,
} from "@/lib/mag";

const pages = [page1, page2] as MagWidget[][];
const PHONE_PROJECT_GAP = 48;
const CLUSTER_Y_SLOP = 32;

type PhoneLayout = {
  tops: Record<string, number>;
  heights: number[];
};

function widgetContentBox(widget: HTMLElement, originY: number) {
  const text = widget.querySelector<HTMLElement>(".text-viewer");
  if (text) {
    return { top: originY, bottom: originY + text.offsetHeight };
  }

  const slide = widget.querySelector<HTMLElement>(".slideshow");
  if (slide) {
    return {
      top: originY + slide.offsetTop,
      bottom: originY + slide.offsetTop + slide.offsetHeight,
    };
  }

  return { top: originY, bottom: originY + widget.offsetHeight };
}

function compactPhoneProjects(
  page: HTMLElement,
  widgets: MagWidget[],
  originalHeight: number,
): { tops: Record<string, number>; height: number } {
  type Item = {
    wid: string;
    y: number;
    top: number;
    bottom: number;
    slideshow: boolean;
  };

  const items: Item[] = [];
  for (const widget of widgets) {
    if (widget.type === "background") continue;
    const box = resolveWidget(widget, true);
    if (box.hidden) continue;
    const node = page.querySelector<HTMLElement>(`[data-wid="${widget.wid}"]`);
    if (!node) continue;
    const content = widgetContentBox(node, box.y);
    items.push({
      wid: widget.wid,
      y: box.y,
      top: content.top,
      bottom: content.bottom,
      slideshow: widget.type === "slideshow",
    });
  }

  items.sort((a, b) => a.y - b.y || a.top - b.top);

  const clusters: Item[][] = [];
  for (const item of items) {
    const cluster = clusters[clusters.length - 1];
    if (cluster && item.y <= cluster[0].y + CLUSTER_Y_SLOP) {
      cluster.push(item);
    } else {
      clusters.push([item]);
    }
  }

  const tops: Record<string, number> = {};
  let shift = 0;
  let seenProject = false;
  let prevBottom = 0;

  for (const cluster of clusters) {
    const clusterTop = Math.min(...cluster.map((item) => item.top));
    const clusterBottom = Math.max(...cluster.map((item) => item.bottom));
    const startsProject = cluster.some((item) => item.slideshow);

    if (seenProject && prevBottom > 0) {
      const gap = clusterTop - shift - prevBottom;
      if (gap > PHONE_PROJECT_GAP) {
        shift += gap - PHONE_PROJECT_GAP;
      }
    }

    if (startsProject) seenProject = true;

    for (const item of cluster) {
      tops[item.wid] = item.y - shift;
    }
    prevBottom = clusterBottom - shift;
  }

  const originalLastBottom = Math.max(0, ...items.map((item) => item.bottom));
  const bottomPad = Math.max(originalHeight - originalLastBottom, 24);

  return {
    tops,
    height: prevBottom + bottomPad,
  };
}

function ShapeWidget({
  widget,
  width,
  height,
}: {
  widget: MagWidget;
  width: number;
  height: number;
}) {
  const stroke = hexToRgba(widget.bg_color ?? "0059ff", widget.bg_opacity ?? 1);
  const y = height / 2;
  return (
    <svg width={width} height={height} aria-hidden="true">
      <path
        d={`M0 ${y} L${width} ${y}`}
        fill="none"
        stroke={stroke}
        strokeWidth={widget.weight ?? 1}
      />
    </svg>
  );
}

function PageCanvas({
  widgets,
  phone,
  height,
  tops,
  pageRef,
}: {
  widgets: MagWidget[];
  phone: boolean;
  height: number;
  tops?: Record<string, number>;
  pageRef?: (node: HTMLElement | null) => void;
}) {
  const width = phone ? PHONE_WIDTH : DESKTOP_WIDTH;

  return (
    <article className="mag-page" ref={pageRef} style={{ width, height }}>
      {widgets.map((widget) => {
        if (widget.type === "background") {
          return (
            <div
              key={widget.wid}
              className="mag-bg"
              style={{ backgroundColor: `#${widget.color ?? "e9eaec"}` }}
            />
          );
        }

        const box = resolveWidget(widget, phone);
        if (box.hidden) return null;

        return (
          <div
            key={widget.wid}
            data-wid={widget.wid}
            className={`mag-widget mag-${widget.type}`}
            style={{
              left: box.x,
              top: tops?.[widget.wid] ?? box.y,
              width: box.w,
              height: box.h,
              zIndex: box.z,
            }}
          >
            {widget.type === "text" ? (
              <TextWidget
                blocks={widget.blocks ?? []}
                blocksMeta={box.blocksMeta}
                styles={box.styles}
                entityMap={box.entityMap}
              />
            ) : null}
            {widget.type === "shape" ? (
              <ShapeWidget widget={widget} width={box.w} height={box.h} />
            ) : null}
            {widget.type === "slideshow" ? (
              <SlideshowWidget
                pictures={widget.pictures ?? []}
                label="Project image"
                fill={Boolean(widget.theme_data?.fill)}
                background={widget.background}
                showArrows={widget.theme_data?.arrows !== false}
              />
            ) : null}
          </div>
        );
      })}
    </article>
  );
}

export function MagSite() {
  const [viewportWidth, setViewportWidth] = useState(DESKTOP_WIDTH);
  const [phoneLayout, setPhoneLayout] = useState<PhoneLayout | null>(null);
  const pageNodes = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const update = () => setViewportWidth(document.documentElement.clientWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const phone = viewportWidth < PHONE_BREAKPOINT;
  const designWidth = phone ? PHONE_WIDTH : DESKTOP_WIDTH;
  const pageHeights = useMemo(() => {
    if (!phone) return [...DESKTOP_PAGE_HEIGHTS];
    return phoneLayout?.heights ?? [...PHONE_PAGE_HEIGHTS];
  }, [phone, phoneLayout]);
  const scale = viewportWidth / designWidth;
  const totalHeight = useMemo(
    () => pageHeights.reduce((sum, value) => sum + value, 0),
    [pageHeights],
  );

  useLayoutEffect(() => {
    if (!phone) return;

    const measure = () => {
      const heights: number[] = [];
      const tops: Record<string, number> = {};

      pages.forEach((widgets, index) => {
        const node = pageNodes.current[index];
        const originalHeight = PHONE_PAGE_HEIGHTS[index];
        if (!node || index > 0) {
          heights[index] = originalHeight;
          return;
        }

        const compacted = compactPhoneProjects(node, widgets, originalHeight);
        Object.assign(tops, compacted.tops);
        heights[index] = compacted.height;
      });

      setPhoneLayout((current) => {
        const sameHeights =
          current?.heights.length === heights.length &&
          current.heights.every((value, index) => value === heights[index]);
        const sameTops =
          current &&
          Object.keys(tops).length === Object.keys(current.tops).length &&
          Object.entries(tops).every(([wid, top]) => current.tops[wid] === top);
        return sameHeights && sameTops ? current : { tops, heights };
      });
    };

    measure();
    void document.fonts?.ready.then(measure);
  }, [phone, viewportWidth]);

  return (
    <div className="mag-root">
      <div className="mag-outer" style={{ height: totalHeight * scale }}>
        <div
          className="mag-scaler"
          style={{
            width: designWidth,
            transform: `scale(${scale})`,
          }}
        >
          {pages.map((widgets, index) => (
            <PageCanvas
              key={index}
              widgets={widgets}
              phone={phone}
              height={pageHeights[index]}
              tops={phone ? phoneLayout?.tops : undefined}
              pageRef={(node) => {
                pageNodes.current[index] = node;
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
