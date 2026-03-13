"use client";

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

interface SliderProps extends React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  trackColor?: string;
}

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  SliderProps
>(({ className, trackColor, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center",
      className
    )}
    {...props}
  >
    <SliderPrimitive.Track
      className="relative h-1.5 w-full grow overflow-hidden rounded-full"
      style={{ backgroundColor: "var(--border)" }}
    >
      <SliderPrimitive.Range
        className="absolute h-full rounded-full transition-colors"
        style={{ backgroundColor: trackColor ?? "var(--accent)" }}
      />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className="block h-4 w-4 rounded-full border-2 shadow transition-transform focus-visible:outline-none focus-visible:ring-2 hover:scale-110 active:scale-95 cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: trackColor ?? "var(--accent)",
        borderColor: "var(--surface)",
        boxShadow: "0 1px 6px var(--shadow)",
      }}
    />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
