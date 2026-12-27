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

const SWIPE_MIN_PX = 40;
const AXIS_LOCK_PX = 8;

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
};

export function SlideshowWidget({
  pictures,
  label,
  fill = false,
}: {
  pictures: Picture[];
  label: string;
  fill?: boolean;
}) {
  const slides = useMemo(
    () => [...pictures].sort((a, b) => a.num - b.num),
    [pictures],
  );
  const [index, setIndex] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const swipe = useRef<SwipeState | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (delta: number) => {
      setIndex((current) => (current + delta + slides.length) % slides.length);
    },
    [slides.length],
  );

  const resetDrag = useCallback(() => {
    swipe.current = null;
    setDragging(false);
    setDragX(0);
  }, []);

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

  useEffect(() => {
    const preventScroll = (event: TouchEvent) => {
      if (swipe.current?.axis === "horizontal") event.preventDefault();
    };
    const nodes = [frameRef.current, overlayRef.current].filter(
      (node): node is HTMLDivElement => Boolean(node),
    );
    for (const node of nodes) {
      node.addEventListener("touchmove", preventScroll, { passive: false });
    }
    return () => {
      for (const node of nodes) {
        node.removeEventListener("touchmove", preventScroll);
      }
    };
  }, [fullscreen]);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (slides.length < 2) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) {
      return;
    }

    const target = event.currentTarget;
    swipe.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: "undecided",
      scale: elementScale(target),
      width: target.offsetWidth,
    };
    target.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = swipe.current;
    if (!state || state.pointerId !== event.pointerId) return;

    const dx = (event.clientX - state.startX) / state.scale;
    const dy = (event.clientY - state.startY) / state.scale;

    if (state.axis === "undecided") {
      if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
      state.axis = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
      if (state.axis === "horizontal") setDragging(true);
    }

    if (state.axis !== "horizontal") return;

    const max = Math.max(state.width * 0.55, SWIPE_MIN_PX);
    setDragX(Math.max(-max, Math.min(max, dx)));
  };

  const finishSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const state = swipe.current;
    if (!state || state.pointerId !== event.pointerId) {
      resetDrag();
      return;
    }

    const dx = (event.clientX - state.startX) / state.scale;
    const dy = (event.clientY - state.startY) / state.scale;
    const threshold = Math.min(SWIPE_MIN_PX, Math.max(24, state.width * 0.16));
    const committed =
      state.axis === "horizontal" &&
      Math.abs(dx) >= threshold &&
      Math.abs(dx) > Math.abs(dy);

    swipe.current = null;
    setDragging(false);
    setDragX(0);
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

  const imageStyle = {
    transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
    transition: dragging ? "none" : "transform 180ms ease",
  };

  const frame = (
    <div
      ref={frameRef}
      className={dragging ? "slideshow is-swiping" : "slideshow"}
      {...swipeHandlers}
    >
      <div className="slideshow-image" style={imageStyle}>
        <SlideImage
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
      <div className="slideshow-arrows">
        <button
          type="button"
          aria-label="Previous slide"
          onClick={() => go(-1)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ui/RasterizedImage-d36f4866-3b9c-437e-ae42-37edfb2b558a.png"
            alt=""
          />
        </button>
        <button type="button" aria-label="Next slide" onClick={() => go(1)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ui/RasterizedImage-4762db58-0d86-41df-b95e-ac763488d89a.png"
            alt=""
          />
        </button>
      </div>
    </div>
  );

  const overlay =
    fullscreen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={overlayRef}
            className={
              dragging ? "slideshow-overlay is-swiping" : "slideshow-overlay"
            }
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
            <div className="slideshow-overlay-stage" style={imageStyle}>
              <SlideImage
                picture={current}
                alt={`${label} ${index + 1}`}
                fill={fill}
              />
            </div>
            <div className="slideshow-arrows overlay">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => go(-1)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/ui/RasterizedImage-d36f4866-3b9c-437e-ae42-37edfb2b558a.png"
                  alt=""
                />
              </button>
              <button type="button" aria-label="Next slide" onClick={() => go(1)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/ui/RasterizedImage-4762db58-0d86-41df-b95e-ac763488d89a.png"
                  alt=""
                />
              </button>
            </div>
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
