"use client";

import * as React from "react";
import HelpOutlineIcon from "@mui/icons-material/HelpOutlined";
import IconButton from "@mui/material/IconButton";

import { HintTooltip } from "@/components/common/hint-tooltip";

interface HelpPopoverProps {
	text: string;
	label?: string;
}

/** Help icon with hover tooltip on desktop and tap-to-show tooltip on touch devices. */
export function HelpPopover({ text, label = "Help" }: HelpPopoverProps): React.JSX.Element {
	return (
		<HintTooltip title={text}>
			<IconButton size="small" aria-label={label} sx={{ p: 0 }}>
				<HelpOutlineIcon sx={{ fontSize: 16, color: "text.secondary" }} />
			</IconButton>
		</HintTooltip>
	);
}
