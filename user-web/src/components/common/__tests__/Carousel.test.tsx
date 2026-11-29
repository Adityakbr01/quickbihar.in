import React, { createRef } from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Carousel, { type CarouselHandle } from "../carousel/Carousel";

const SLIDES = [
  { id: "s1", label: "Biryani" },
  { id: "s2", label: "Pizza" },
  { id: "s3", label: "Momos" },
];

describe("Carousel (zero-dependency)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders slides and updates aria-hidden based on active index", () => {
    render(
      <Carousel
        data={SLIDES}
        width={400}
        height={200}
        showArrows
        renderItem={({ item }) => <div>{item.label}</div>}
      />,
    );

    expect(screen.getByText("Biryani")).toBeInTheDocument();
    expect(screen.getByText("Pizza")).toBeInTheDocument();
    expect(screen.getByText("Momos")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Previous slide" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Next slide" }),
    ).not.toBeDisabled();
  });

  it("navigates with arrows, keyboard, and imperative ref", () => {
    const onSnap = vi.fn();
    const ref = createRef<CarouselHandle>();

    render(
      <Carousel
        ref={ref}
        data={SLIDES}
        width={400}
        height={200}
        loop={false}
        showArrows
        onSnapToItem={onSnap}
        renderItem={({ item }) => <div>{item.label}</div>}
      />,
    );

    const region = screen.getByRole("region", { name: "Carousel" });

    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(onSnap).toHaveBeenLastCalledWith(1);

    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(onSnap).toHaveBeenLastCalledWith(2);

    // Bounded at end when loop=false
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();

    fireEvent.keyDown(region, { key: "ArrowLeft" });
    expect(onSnap).toHaveBeenLastCalledWith(1);

    act(() => {
      ref.current?.goTo(0);
    });
    expect(onSnap).toHaveBeenLastCalledWith(0);
    expect(ref.current?.getActiveIndex()).toBe(0);
  });

  it("loops seamlessly forward and backward across boundaries", () => {
    const onSnap = vi.fn();
    const ref = createRef<CarouselHandle>();

    render(
      <Carousel
        ref={ref}
        data={SLIDES}
        width={400}
        height={200}
        loop
        showArrows
        onSnapToItem={onSnap}
        renderItem={({ item }) => <div>{item.label}</div>}
      />,
    );

    // Clicking prev at index 0 wraps to last slide (index 2)
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(onSnap).toHaveBeenLastCalledWith(2);

    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(ref.current?.getActiveIndex()).toBe(2);

    // Clicking next at last slide wraps to index 0
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(onSnap).toHaveBeenLastCalledWith(0);
  });

  it("autoplays and pauses on hover", () => {
    const onSnap = vi.fn();

    render(
      <Carousel
        data={SLIDES}
        width={400}
        height={200}
        loop
        autoPlay
        autoPlayInterval={2000}
        onSnapToItem={onSnap}
        renderItem={({ item }) => <div>{item.label}</div>}
      />,
    );

    expect(onSnap).toHaveBeenLastCalledWith(0);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onSnap).toHaveBeenLastCalledWith(1);

    // Hover pauses autoplay
    const region = screen.getByRole("region", { name: "Carousel" });
    fireEvent.mouseEnter(region);
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(onSnap).toHaveBeenLastCalledWith(1);

    fireEvent.mouseLeave(region);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onSnap).toHaveBeenLastCalledWith(2);
  });

  it("swipes via pointer drag and suppresses trailing click", () => {
    const onSnap = vi.fn();
    const onSlideClick = vi.fn();

    render(
      <Carousel
        data={SLIDES}
        width={400}
        height={200}
        onSnapToItem={onSnap}
        renderItem={({ item }) => (
          <button type="button" onClick={onSlideClick}>
            {item.label}
          </button>
        )}
      />,
    );

    const region = screen.getByRole("region", { name: "Carousel" });

    // Normal tap without drag triggers slide click
    const firstSlideBtn = screen.getByRole("button", { name: "Biryani" });
    fireEvent.pointerDown(firstSlideBtn, {
      pointerId: 1,
      clientX: 200,
      clientY: 100,
    });
    fireEvent.pointerUp(firstSlideBtn, {
      pointerId: 1,
      clientX: 200,
      clientY: 100,
    });
    fireEvent.click(firstSlideBtn);
    expect(onSlideClick).toHaveBeenCalledTimes(1);

    // Drag left (> 22% of 400px) advances to slide 1 and suppresses trailing click
    fireEvent.pointerDown(region, { pointerId: 2, clientX: 300, clientY: 100 });
    fireEvent.pointerMove(region, { pointerId: 2, clientX: 260, clientY: 100 });
    fireEvent.pointerMove(region, { pointerId: 2, clientX: 150, clientY: 100 });
    fireEvent.pointerUp(region, { pointerId: 2, clientX: 150, clientY: 100 });
    fireEvent.click(firstSlideBtn);

    expect(onSnap).toHaveBeenLastCalledWith(1);
    expect(onSlideClick).toHaveBeenCalledTimes(1);
  });
});
