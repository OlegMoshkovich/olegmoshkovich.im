"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import type { Picture } from "@/lib/mag";
import { pictureSrc } from "@/lib/mag";

const AXIS_LOCK_PX = 6;
const SWIPE_MIN_PX = 22;
const FLICK_MIN_PX = 10;
const FLICK_MIN_SPEED = 0.22; // design px per ms
const SAMPLE_WINDOW_MS = 100;

function SlideImage({
  picture,
  alt,
  fill = false,
}: {
  picture: Picture;
  alt: string;
  fill?: boolean;
}) {
  const cover = fill || Boolean(picture.cover);
  const className = cover ? "is-fill" : undefined;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={pictureSrc(picture.lambdaUrl)}
      alt={alt}
      width={picture.width}
      height={picture.height}
      draggable={false}
      decoding="async"
      className={className || undefined}
    />
  );
}

function elementScale(element: HTMLElement) {
  const width = element.offsetWidth;
  if (!width) return 1;
  return element.getBoundingClientRect().width / width || 1;
}

type SwipeState = {
  pointerId: number;
  startX: number;
  startY: number;
  axis: "undecided" | "horizontal" | "vertical";
  scale: number;
  width: number;
  samples: { x: number; t: number }[];
};

export function SlideshowWidget({
  pictures,
  label,
  fill = false,
  background,
  showArrows = true,
}: {
  pictures: Picture[];
  label: string;
  fill?: boolean;
  background?: string;
  showArrows?: boolean;
}) {
  const slides = useMemo(
    () => [...pictures].sort((a, b) => a.num - b.num),
    [pictures],
  );
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const swipe = useRef<SwipeState | null>(null);
  const frameStageRef = useRef<HTMLDivElement>(null);
  const overlayStageRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (delta: number) => {
      setIndex((current) => (current + delta + slides.length) % slides.length);
    },
    [slides.length],
  );

  const setStageX = useCallback((x: number, animate = false) => {
    for (const node of [frameStageRef.current, overlayStageRef.current]) {
      if (!node) continue;
      node.style.transition = animate ? "transform 140ms ease-out" : "none";
      node.style.transform = x ? `translate3d(${x}px, 0, 0)` : "";
    }
  }, []);

  // Keep the next and previous photos decoded so swiping never waits on a
  // multi-megabyte image fetch or decode.
  useEffect(() => {
    if (typeof window === "undefined" || slides.length < 2) return;
    for (const delta of [-1, 1]) {
      const picture = slides[(index + delta + slides.length) % slides.length];
      const image = new window.Image();
      image.decoding = "async";
      image.src = pictureSrc(picture.lambdaUrl);
      void image.decode?.().catch(() => {});
    }
  }, [index, slides]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, go]);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (slides.length < 2) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) {
      return;
    }

    const target = event.currentTarget;
    setStageX(0);
    swipe.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: "undecided",
      scale: elementScale(target),
      width: target.offsetWidth,
      samples: [{ x: 0, t: event.timeStamp }],
    };
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is unavailable for synthetic events on some engines.
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = swipe.current;
    if (!state || state.pointerId !== event.pointerId) return;

    const dx = (event.clientX - state.startX) / state.scale;
    const dy = (event.clientY - state.startY) / state.scale;

    if (state.axis === "undecided") {
      if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
      state.axis = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
      if (state.axis !== "horizontal") return;
    }

    if (state.axis !== "horizontal") return;

    state.samples.push({ x: dx, t: event.timeStamp });
    const cutoff = event.timeStamp - SAMPLE_WINDOW_MS;
    while (state.samples.length > 2 && state.samples[1].t < cutoff) {
      state.samples.shift();
    }

    const max = Math.max(state.width * 0.45, SWIPE_MIN_PX * 2);
    setStageX(Math.max(-max, Math.min(max, dx)));
  };

  const finishSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const state = swipe.current;
    if (!state || state.pointerId !== event.pointerId) {
      setStageX(0, true);
      return;
    }

    const dx = (event.clientX - state.startX) / state.scale;
    const dy = (event.clientY - state.startY) / state.scale;
    swipe.current = null;

    // A light tap on the left/right side advances on touch devices, so a short
    // flick or tap is enough instead of a full drag.
    if (
      state.axis === "undecided" &&
      event.pointerType === "touch" &&
      Math.abs(dx) < AXIS_LOCK_PX &&
      Math.abs(dy) < AXIS_LOCK_PX
    ) {
      const rect = event.currentTarget.getBoundingClientRect();
      go(event.clientX - rect.left >= rect.width / 2 ? 1 : -1);
      setStageX(0);
      return;
    }

    const recent = state.samples.filter(
      (sample) => event.timeStamp - sample.t <= SAMPLE_WINDOW_MS,
    );
    const first = recent[0] ?? state.samples[0];
    const elapsed = Math.max(event.timeStamp - first.t, 1);
    const vx = (dx - first.x) / elapsed;
    const distanceThreshold = Math.min(
      SWIPE_MIN_PX,
      Math.max(14, state.width * 0.07),
    );
    const committed =
      state.axis === "horizontal" &&
      Math.abs(dx) > Math.abs(dy) &&
      (Math.abs(dx) >= distanceThreshold ||
        (Math.abs(dx) >= FLICK_MIN_PX &&
          Math.abs(vx) >= FLICK_MIN_SPEED &&
          Math.sign(vx) === Math.sign(dx)));

    setStageX(0, !committed);
    if (committed) go(dx < 0 ? 1 : -1);
  };

  const swipeHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp: finishSwipe,
    onPointerCancel: finishSwipe,
  };

  const current = slides[index];
  if (!current) return null;

  const arrows =
    showArrows && slides.length > 1 ? (
      <div className="slideshow-arrows">
        <button
          type="button"
          aria-label="Previous slide"
          onClick={() => {
            setStageX(0);
            go(-1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ui/RasterizedImage-d36f4866-3b9c-437e-ae42-37edfb2b558a.png"
            alt=""
          />
        </button>
        <button
          type="button"
          aria-label="Next slide"
          onClick={() => {
            setStageX(0);
            go(1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ui/RasterizedImage-4762db58-0d86-41df-b95e-ac763488d89a.png"
            alt=""
          />
        </button>
      </div>
    ) : null;

  const frame = (
    <div
      className="slideshow"
      style={background ? { background } : undefined}
      {...swipeHandlers}
    >
      <div className="slideshow-image" ref={frameStageRef}>
        <SlideImage
          key={index}
          picture={current}
          alt={`${label} ${index + 1}`}
          fill={fill}
        />
      </div>
      <button
        type="button"
        className="slideshow-fullscreen"
        aria-label={fullscreen ? "Exit fullscreen" : "View fullscreen"}
        onClick={() => setFullscreen((value) => !value)}
      >
        <svg width="17" height="17" viewBox="0 0 17 17" aria-hidden="true">
          <path
            fill="#0059ff"
            d="M12.76 4.74 10.26 7.24a1 1 0 0 1-1.42-1.41l2.5-2.5-1.62-1.62A1 1 0 0 1 10.43 0h4.58A1 1 0 0 1 16.01 1v4.59a1 1 0 0 1-1.71.7L12.76 4.74ZM4.21 13.24 1.71 15.74A1 1 0 0 1 .29 14.33l2.5-2.5L1.17 10.2A1 1 0 0 1 1.88 8.5h4.58a1 1 0 0 1 1 1v4.59a1 1 0 0 1-1.7.7L4.21 13.24Z"
          />
        </svg>
      </button>
      {arrows}
    </div>
  );

  const overlay =
    fullscreen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="slideshow-overlay"
            role="dialog"
            aria-modal="true"
            {...swipeHandlers}
          >
            <button
              type="button"
              className="slideshow-overlay-close"
              aria-label="Close fullscreen"
              onClick={() => setFullscreen(false)}
            >
              Close
            </button>
            <div className="slideshow-overlay-stage" ref={overlayStageRef}>
              <SlideImage
                key={index}
                picture={current}
                alt={`${label} ${index + 1}`}
                fill={fill}
              />
            </div>
            {showArrows && slides.length > 1 ? (
              <div className="slideshow-arrows overlay">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => {
                    setStageX(0);
                    go(-1);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/ui/RasterizedImage-d36f4866-3b9c-437e-ae42-37edfb2b558a.png"
                    alt=""
                  />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => {
                    setStageX(0);
                    go(1);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/ui/RasterizedImage-4762db58-0d86-41df-b95e-ac763488d89a.png"
                    alt=""
                  />
                </button>
              </div>
            ) : null}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {frame}
      {overlay}
    </>
  );
}
