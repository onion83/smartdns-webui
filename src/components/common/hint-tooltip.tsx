"use client";

import * as React from "react";
import MuiTooltip, { type TooltipProps } from "@mui/material/Tooltip";

/** Tooltip with touch-friendly delays: a tap shows the hint immediately. */
export function HintTooltip(props: TooltipProps): React.JSX.Element {
  return (
    <MuiTooltip
      enterTouchDelay={0}
      leaveTouchDelay={2500}
      describeChild
      {...props}
    />
  );
}
