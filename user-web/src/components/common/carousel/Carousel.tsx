import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface CarouselHandle {
  goTo: (index: number, animated?: boolean) => void;
  next: () => void;
  prev: () => void;
  getActiveIndex: () => number;
}

export interface CarouselProps<T = any> {
  data?: T[];
  renderItem?: (info: { item: T; index: number }) => React.ReactNode;
  width?: number | string;
  height?: number | string;
  loop?: boolean;
  autoPlay?: boolean;
  autoPlayInterval?: number;
  defaultIndex?: number;
  scrollAnimationDuration?: number;
  vertical?: boolean;
  showArrows?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  onSnapToItem?: (index: number) => void;
  onProgressChange?: (offsetProgress: number, absoluteProgress: number) => void;
}

const DRAG_LOCK_THRESHOLD_PX = 6;
const SWIPE_DISTANCE_RATIO = 0.22;
const SWIPE_VELOCITY_THRESHOLD = 0.35; // px/ms

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function normalizeLoopProgress(value: number, count: number): number {
  if (count <= 0) return 0;
  const mod = value % count;
  return mod < 0 ? mod + count : mod;
}

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Zero-dependency responsive Carousel with:
 * - Unified mouse/touch pointer drag with vertical scroll pass-through
 * - Click suppression after drag so swiping a slide never misfires its CTA
 * - Seamless forward/backward infinite loop via head/tail clones
 * - Autoplay that pauses on hover, drag, focus, and hidden browser tabs
 * - Keyboard Left/Right navigation and optional desktop arrow controls
 */
function CarouselInner<T = any>(
  {
    data = [],
    renderItem,
    width,
    height,
    loop = false,
    autoPlay = false,
    autoPlayInterval = 3000,
    defaultIndex = 0,
    scrollAnimationDuration = 380,
    vertical = false,
    showArrows = false,
    ariaLabel = "Carousel",
    className,
    style,
    onSnapToItem,
    onProgressChange,
  }: CarouselProps<T>,
  ref: React.ForwardedRef<CarouselHandle>,
) {
  const items = Array.isArray(data) ? data : [];
  const count = items.length;
  const canSlide = count > 1;
  const isLoop = Boolean(loop && canSlide);

  const initialReal = clamp(defaultIndex, 0, Math.max(0, count - 1));
  const [realIndex, setRealIndex] = useState(initialReal);
  const [trackIndex, setTrackIndex] = useState(
    isLoop ? initialReal + 1 : initialReal,
  );
  const [isAnimating, setIsAnimating] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState !== "hidden",
  );
  const [interactionTick, setInteractionTick] = useState(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [measuredAxisSize, setMeasuredAxisSize] = useState<number>(() =>
    typeof (vertical ? height : width) === "number"
      ? Number(vertical ? height : width)
      : 360,
  );

  const pendingWrapRef = useRef<number | null>(null);
  const wrapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastAxis: number;
    lastTime: number;
    velocity: number;
    decided: boolean;
    locked: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastAxis: 0,
    lastTime: 0,
    velocity: 0,
    decided: false,
    locked: false,
  });

  const durationMs = prefersReducedMotion()
    ? 0
    : clamp(
        typeof scrollAnimationDuration === "number"
          ? scrollAnimationDuration
          : 380,
        120,
        800,
      );

  const clearWrapTimeout = useCallback(() => {
    if (wrapTimeoutRef.current) {
      clearTimeout(wrapTimeoutRef.current);
      wrapTimeoutRef.current = null;
    }
  }, []);

  const settlePendingWrap = useCallback(() => {
    if (pendingWrapRef.current === null) return false;
    const target = pendingWrapRef.current;
    pendingWrapRef.current = null;
    clearWrapTimeout();
    setIsAnimating(false);
    setTrackIndex(isLoop ? target + 1 : target);
    setRealIndex(target);
    return true;
  }, [clearWrapTimeout, isLoop]);

  const emitSelection = useCallback(
    (nextReal: number) => {
      try {
        onSnapToItem?.(nextReal);
      } catch {}
      try {
        onProgressChange?.(0, nextReal);
      } catch {}
    },
    [onProgressChange, onSnapToItem],
  );

  // Measure viewport dimension along the slide axis for drag threshold/progress math.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const nextSize = vertical ? rect.height : rect.width;
      if (nextSize > 0) {
        setMeasuredAxisSize(nextSize);
      } else {
        const propSize = vertical ? height : width;
        if (typeof propSize === "number" && propSize > 0) {
          setMeasuredAxisSize(propSize);
        }
      }
    };

    updateSize();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [height, vertical, width]);

  // Keep slide index valid when async data loads or shrinks.
  useEffect(() => {
    clearWrapTimeout();
    pendingWrapRef.current = null;
    if (count === 0) {
      setRealIndex(0);
      setTrackIndex(0);
      setIsAnimating(false);
      return;
    }
    const clamped = clamp(realIndex, 0, count - 1);
    const nextTrack = isLoop ? clamped + 1 : clamped;
    setIsAnimating(false);
    setRealIndex(clamped);
    setTrackIndex(nextTrack);
    emitSelection(clamped);
    // Only re-sync when slide count or loop mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, isLoop]);

  // Apply non-zero defaultIndex once data becomes available.
  useEffect(() => {
    if (count === 0) return;
    if (defaultIndex > 0) {
      const target = clamp(defaultIndex, 0, count - 1);
      setIsAnimating(false);
      setRealIndex(target);
      setTrackIndex(isLoop ? target + 1 : target);
      emitSelection(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultIndex, count > 0]);

  // Pause autoplay when browser tab is backgrounded.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Cleanup timers on unmount.
  useEffect(() => {
    return () => {
      clearWrapTimeout();
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    };
  }, [clearWrapTimeout]);

  const goToTrack = useCallback(
    (targetTrack: number, animated = true) => {
      if (count === 0) return;
      if (!canSlide) {
        setIsAnimating(false);
        setDragOffset(0);
        setRealIndex(0);
        setTrackIndex(0);
        return;
      }

      settlePendingWrap();
      clearWrapTimeout();

      let nextReal: number;
      let clampedTrack = targetTrack;

      if (isLoop) {
        if (targetTrack <= 0) {
          clampedTrack = 0;
          nextReal = count - 1;
          pendingWrapRef.current = nextReal;
        } else if (targetTrack >= count + 1) {
          clampedTrack = count + 1;
          nextReal = 0;
          pendingWrapRef.current = nextReal;
        } else {
          nextReal = targetTrack - 1;
        }
      } else {
        clampedTrack = clamp(targetTrack, 0, count - 1);
        nextReal = clampedTrack;
      }

      const shouldAnimate = animated && durationMs > 0;
      setDragOffset(0);
      setIsAnimating(shouldAnimate);
      setTrackIndex(clampedTrack);
      setRealIndex(nextReal);
      emitSelection(nextReal);

      if (pendingWrapRef.current !== null) {
        if (!shouldAnimate) {
          settlePendingWrap();
        } else {
          // Safety net if transitionend doesn't fire (e.g., hidden tab or JSDOM).
          wrapTimeoutRef.current = setTimeout(() => {
            settlePendingWrap();
          }, durationMs + 50);
        }
      }
    },
    [
      canSlide,
      clearWrapTimeout,
      count,
      durationMs,
      emitSelection,
      isLoop,
      settlePendingWrap,
    ],
  );

  const goTo = useCallback(
    (index: number, animated = true) => {
      if (count === 0) return;
      const target = isLoop
        ? normalizeLoopProgress(index, count)
        : clamp(index, 0, count - 1);
      goToTrack(isLoop ? target + 1 : target, animated);
    },
    [count, goToTrack, isLoop],
  );

  const next = useCallback(() => {
    if (!canSlide) return;
    setInteractionTick((t) => t + 1);
    if (isLoop) {
      goToTrack(trackIndex + 1, true);
    } else {
      goToTrack(realIndex + 1 >= count ? realIndex : realIndex + 1, true);
    }
  }, [canSlide, count, goToTrack, isLoop, realIndex, trackIndex]);

  const prev = useCallback(() => {
    if (!canSlide) return;
    setInteractionTick((t) => t + 1);
    if (isLoop) {
      goToTrack(trackIndex - 1, true);
    } else {
      goToTrack(realIndex - 1 < 0 ? 0 : realIndex - 1, true);
    }
  }, [canSlide, goToTrack, isLoop, realIndex, trackIndex]);

  useImperativeHandle(
    ref,
    () => ({
      goTo: (index: number, animated = true) => {
        setInteractionTick((t) => t + 1);
        goTo(index, animated);
      },
      next,
      prev,
      getActiveIndex: () => realIndex,
    }),
    [goTo, next, prev, realIndex],
  );

  // AutoPlay timer — pauses on hover, drag, hidden tab, or single-slide state.
  useEffect(() => {
    if (!autoPlay || !canSlide || isHovered || isDragging || !isTabVisible) {
      return;
    }
    const intervalMs = Math.max(1000, autoPlayInterval || 3000);
    const timer = setInterval(() => {
      if (isLoop) {
        goToTrack(realIndex + 2, true);
      } else {
        const nextIdx = realIndex + 1 >= count ? 0 : realIndex + 1;
        goToTrack(nextIdx, true);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [
    autoPlay,
    autoPlayInterval,
    canSlide,
    count,
    goToTrack,
    interactionTick,
    isDragging,
    isHovered,
    isLoop,
    isTabVisible,
    realIndex,
  ]);

  const renderedSlides = useMemo(() => {
    if (count === 0) return [];
    if (!isLoop) {
      return items.map((item, idx) => ({
        item,
        realIdx: idx,
        renderKey: String(
          (item as any)?.id ?? (item as any)?._id ?? (item as any)?.key ?? idx,
        ),
      }));
    }
    return [
      {
        item: items[count - 1],
        realIdx: count - 1,
        renderKey: `clone-prev-${String((items[count - 1] as any)?.id ?? (items[count - 1] as any)?._id ?? count - 1)}`,
      },
      ...items.map((item, idx) => ({
        item,
        realIdx: idx,
        renderKey: String(
          (item as any)?.id ?? (item as any)?._id ?? (item as any)?.key ?? idx,
        ),
      })),
      {
        item: items[0],
        realIdx: 0,
        renderKey: `clone-next-${String((items[0] as any)?.id ?? (items[0] as any)?._id ?? 0)}`,
      },
    ];
  }, [count, isLoop, items]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSlide) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest?.('[data-carousel-control="true"]')) return;

    const axisPos = vertical ? e.clientY : e.clientX;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastAxis: axisPos,
      lastTime: performance.now(),
      velocity: 0,
      decided: false,
      locked: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    const primaryDelta = vertical ? dy : dx;
    const crossDelta = vertical ? dx : dy;

    if (!st.decided) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_LOCK_THRESHOLD_PX) {
        return;
      }
      st.decided = true;
      if (Math.abs(crossDelta) > Math.abs(primaryDelta)) {
        // User is scrolling the page along the cross axis — release drag.
        st.active = false;
        st.locked = false;
        return;
      }
      st.locked = true;
      settlePendingWrap();
      setIsAnimating(false);
      setIsDragging(true);
      suppressClickRef.current = true;
      if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }

    if (!st.locked) return;

    const now = performance.now();
    const axisPos = vertical ? e.clientY : e.clientX;
    const dt = Math.max(1, now - st.lastTime);
    st.velocity = (axisPos - st.lastAxis) / dt;
    st.lastAxis = axisPos;
    st.lastTime = now;

    let offset = primaryDelta;
    if (!isLoop) {
      const atStart = realIndex === 0 && offset > 0;
      const atEnd = realIndex === count - 1 && offset < 0;
      if (atStart || atEnd) {
        offset *= 0.25;
      }
    }

    setDragOffset(offset);
    if (measuredAxisSize > 0) {
      const base = isLoop ? trackIndex - 1 : trackIndex;
      const liveProgress = base - offset / measuredAxisSize;
      try {
        onProgressChange?.(
          -offset / measuredAxisSize,
          isLoop
            ? normalizeLoopProgress(liveProgress, count)
            : clamp(liveProgress, 0, count - 1),
        );
      } catch {}
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const wasLocked = st.locked;
    const velocity = st.velocity;
    const finalDelta = vertical ? e.clientY - st.startY : e.clientX - st.startX;

    st.active = false;
    st.locked = false;
    st.pointerId = null;

    if (!wasLocked) return;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    setIsDragging(false);
    setInteractionTick((t) => t + 1);

    // Keep click suppression briefly so the trailing synthetic click after pointerup is swallowed.
    suppressClickRef.current = true;
    if (suppressTimerRef.current) clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false;
    }, 100);

    const threshold = Math.max(24, measuredAxisSize * SWIPE_DISTANCE_RATIO);
    const shouldMoveNext =
      finalDelta < -threshold ||
      (velocity < -SWIPE_VELOCITY_THRESHOLD && finalDelta < -12);
    const shouldMovePrev =
      finalDelta > threshold ||
      (velocity > SWIPE_VELOCITY_THRESHOLD && finalDelta > 12);

    if (shouldMoveNext) {
      if (isLoop) {
        goToTrack(trackIndex + 1, true);
      } else {
        goToTrack(Math.min(count - 1, realIndex + 1), true);
      }
    } else if (shouldMovePrev) {
      if (isLoop) {
        goToTrack(trackIndex - 1, true);
      } else {
        goToTrack(Math.max(0, realIndex - 1), true);
      }
    } else {
      // Snap back to active slide.
      goToTrack(trackIndex, true);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canSlide) return;
    if (
      (!vertical && e.key === "ArrowRight") ||
      (vertical && e.key === "ArrowDown")
    ) {
      e.preventDefault();
      next();
    } else if (
      (!vertical && e.key === "ArrowLeft") ||
      (vertical && e.key === "ArrowUp")
    ) {
      e.preventDefault();
      prev();
    }
  };

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== "transform") return;
    if (!settlePendingWrap()) {
      setIsAnimating(false);
    }
  };

  const transformValue = vertical
    ? `translate3d(0, calc(${-trackIndex * 100}% + ${dragOffset}px), 0)`
    : `translate3d(calc(${-trackIndex * 100}% + ${dragOffset}px), 0, 0)`;

  const viewportStyle: React.CSSProperties = {
    position: "relative",
    width: width ?? "100%",
    height: height ?? "auto",
    overflow: "hidden",
    userSelect: "none",
    ...style,
  };

  return (
    <div
      ref={viewportRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={canSlide ? 0 : undefined}
      className={
        className ? `group outline-none ${className}` : "group outline-none"
      }
      style={viewportStyle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
      onKeyDown={handleKeyDown}
    >
      <div
        onTransitionEnd={handleTransitionEnd}
        style={{
          display: "flex",
          flexDirection: vertical ? "column" : "row",
          height: "100%",
          width: "100%",
          touchAction: vertical ? "pan-x" : "pan-y",
          transform: transformValue,
          transition: isAnimating
            ? `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
            : "none",
          willChange: isDragging || isAnimating ? "transform" : "auto",
        }}
      >
        {renderedSlides.map(({ item, realIdx, renderKey }) => (
          <div
            key={renderKey}
            aria-hidden={realIdx !== realIndex}
            style={{
              flex: "0 0 100%",
              minWidth: 0,
              width: "100%",
              height: "100%",
            }}
          >
            {renderItem ? renderItem({ item, index: realIdx }) : null}
          </div>
        ))}
      </div>

      {showArrows && canSlide && !vertical && (
        <>
          <button
            type="button"
            data-carousel-control="true"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            disabled={!isLoop && realIndex === 0}
            aria-label="Previous slide"
            className="absolute top-1/2 left-3 z-10 hidden h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-all duration-200 group-hover:opacity-100 hover:bg-black/75 focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-0 md:flex"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            data-carousel-control="true"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            disabled={!isLoop && realIndex === count - 1}
            aria-label="Next slide"
            className="absolute top-1/2 right-3 z-10 hidden h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm transition-all duration-200 group-hover:opacity-100 hover:bg-black/75 focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-0 md:flex"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}
    </div>
  );
}

export const Carousel = forwardRef(CarouselInner) as <T = any>(
  props: CarouselProps<T> & { ref?: React.Ref<CarouselHandle> },
) => React.ReactElement;

export default Carousel;
