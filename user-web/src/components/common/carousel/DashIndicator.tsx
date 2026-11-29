import React from "react";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";

interface DashIndicatorProps {
  index: number;
  progress: number;
  dataLength: number;
  onSelect?: (index: number) => void;
}

const DashIndicator = ({
  index,
  progress,
  dataLength,
  onSelect,
}: DashIndicatorProps) => {
  const theme = useTheme();
  const diff = Math.abs(progress - index);
  const isActive = diff < 0.5 || diff > dataLength - 0.5;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(index)}
      aria-label={`Go to slide ${index + 1}`}
      aria-current={isActive ? "true" : undefined}
      className="cursor-pointer py-1"
    >
      <span
        className="block h-[3px] rounded-full transition-all duration-200"
        style={{
          width: isActive ? 16 : 8,
          backgroundColor: isActive ? theme.text : theme.tertiaryText,
        }}
      />
    </button>
  );
};

export default DashIndicator;
