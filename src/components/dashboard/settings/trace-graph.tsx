"use client";

import React from "react";
import { Box, Card, Chip, Stack, Typography, useTheme } from "@mui/material";
import type { RuleTraceEvent } from "@/lib/backend/server";

/*
 * Execution trace graph (Inspect Pro Max).
 *
 * The event list returned by the API is linear, but execution is not:
 * subrequests (cname) fork a new segment, post actions (ipset/nftset)
 * are side effects hanging off the result, and upstream replies fan
 * out in parallel and join at the answer. This derives the same
 * node/edge model the CLI uses (main-path cursor, side branches,
 * upstream joins) and renders it as a top-down layered DAG.
 */

const KIND_ROOT = 0;
const KIND_MAIN = 1;
const KIND_SIDE = 2;
const KIND_UPSTREAM = 3;

interface GNode {
	l1: string;
	l2: string;
	kind: number;
	parent: number;
	join: number;
}

function token(detail: string, key: string): string {
	const i = detail.indexOf(key);
	if (i === -1) return "";
	const m = detail.slice(i + key.length).match(/^[^ ,]+/);
	return m ? m[0] : "";
}

export function buildTraceGraph(domain: string, events: RuleTraceEvent[]): GNode[] {
	const nodes: GNode[] = [{ l1: domain, l2: "", kind: KIND_ROOT, parent: -1, join: -1 }];
	/* Event index -> node index. Edges come from the explicit parent field
	 * recorded by the core, not from guessing the structure of a linear
	 * event list. */
	const eventNode: number[] = events.map(() => -1);
	const answerNodes: number[] = [];
	/* Upstream replies join the first answer that follows them; replies that
	 * arrive after the answer (query-all-servers keeps collecting) join the
	 * last one. Mirrors _trace_graph_build() in the CLI so both renderers
	 * agree when a trace contains more than one answer. */
	const pendingServers: number[] = [];

	for (const [i, ev] of events.entries()) {
		if (ev.role === "match") continue;

		const parent = ev.parent >= 0 && eventNode[ev.parent] >= 0 ? eventNode[ev.parent] : 0;
		let kind = KIND_MAIN;
		let l1 = ev.action;
		let l2 = "";

		switch (ev.role) {
			case "server": {
				kind = KIND_UPSTREAM;
				l1 = "server";
				l2 = ev.detail;
				break;
			}
			case "post": {
				kind = KIND_SIDE;
				l2 = ev.detail;
				break;
			}
			case "answer": {
				l1 = "answer";
				l2 = answerLabel(ev.detail);
				break;
			}
			case "decision": {
				if (ev.action === "nameserver") l2 = token(ev.detail, "group=");
				if (ev.action === "cname") l2 = token(ev.detail, "rewrite to ");
				break;
			}
			case "terminal": {
				/* Every local answer terminates the walk: address/cache/hosts,
				 * plus srv/txt/https records. The detail says what was
				 * answered, so show it under the node. */
				l2 = ev.detail.replace(/^answer:\s*/, "");
				break;
			}
			default: {
				/* Modifiers such as speed-check / response-mode carry their
				 * effective mode in the detail; show it under the node. */
				l2 = ev.detail;
				break;
			}
		}

		nodes.push({ l1, l2, kind, parent, join: -1 });
		eventNode[i] = nodes.length - 1;
		if (ev.role === "server") pendingServers.push(eventNode[i]);
		if (ev.role === "answer") {
			answerNodes.push(eventNode[i]);
			for (const s of pendingServers) nodes[s].join = eventNode[i];
			pendingServers.length = 0;
		}
	}

	/* Replies that arrive after the last answer still join it. */
	const lastAnswer = (answerNodes.length > 0 ? answerNodes[answerNodes.length - 1] : -1);
	if (lastAnswer >= 0) {
		for (const s of pendingServers) nodes[s].join = lastAnswer;
	}

	return nodes;
}

function answerLabel(detail: string): string {
	const ips = token(detail, "ips=");
	if (ips) return ips;
	const rdataAt = detail.indexOf("rdata=");
	if (rdataAt !== -1) return detail.slice(rdataAt + 6);
	if (detail.includes("has_soa=1")) return "SOA";
	return "no ip";
}

interface Placed {
	node: GNode;
	x: number;
	y: number;
	w: number;
	h: number;
	lane: number;
}

const LANE_GAP = 52;
const BAND_GAP = 26;

function textWidth(s: string, perChar: number): number {
	return s.length * perChar;
}

function layoutGraph(nodes: GNode[]): { placed: Placed[]; width: number; height: number; laneX: number[] } {
	const band = Array.from({ length: nodes.length }, () => -1);
	const lane = Array.from({ length: nodes.length }, () => 0);

	let cursor = 0;
	for (let i = 0; i < nodes.length; i++) {
		if (nodes[i].kind !== KIND_ROOT && nodes[i].kind !== KIND_MAIN) continue;
		band[i] = cursor++;
		for (let j = 0; j < nodes.length; j++) {
			if ((nodes[j].kind === KIND_SIDE || nodes[j].kind === KIND_UPSTREAM) && nodes[j].parent === i) {
				band[j] = cursor++;
				lane[j] = 1;
				for (const [k, nk] of nodes.entries()) {
					if (nk.kind === KIND_SIDE && nk.parent === j) {
						band[k] = band[j];
						lane[k] = 2;
					}
				}
			}
		}
	}
	for (let i = 0; i < nodes.length; i++) {
		if (band[i] < 0) {
			band[i] = cursor++;
			lane[i] = 0;
		}
	}
	const nband = cursor;

	const boxW = nodes.map((n) => {
		const w = Math.max(textWidth(n.l1, 7.3), textWidth(n.l2, 6.4)) + 20;
		return Math.min(290, Math.max(78, w));
	});
	const boxH = nodes.map((n) => (n.l2 ? 42 : 32));

	const laneW = [0, 0, 0];
	for (const [i] of nodes.entries()) {
		laneW[lane[i]] = Math.max(laneW[lane[i]], boxW[i]);
	}
	const laneX = [0, 0, 0];
	for (let i = 1; i < 3; i++) {
		laneX[i] = laneX[i - 1] + (laneW[i - 1] > 0 ? laneW[i - 1] + LANE_GAP : 0);
	}

	const bandH = Array.from({ length: nband }, () => 0);
	for (const [i] of nodes.entries()) {
		bandH[band[i]] = Math.max(bandH[band[i]], boxH[i]);
	}
	const bandY = Array.from({ length: nband }, () => 0);
	let y = 0;
	for (let b = 0; b < nband; b++) {
		bandY[b] = y;
		y += bandH[b] + BAND_GAP;
	}

	const placed: Placed[] = nodes.map((n, i) => ({
		node: n,
		x: laneX[lane[i]] + (laneW[lane[i]] - boxW[i]) / 2,
		y: bandY[band[i]],
		w: boxW[i],
		h: boxH[i],
		lane: lane[i],
	}));

	return { placed, width: laneX[2] + laneW[2], height: y - BAND_GAP, laneX };
}

function centerX(p: Placed): number {
	return p.x + p.w / 2;
}

export function TraceGraph({ domain, events }: { domain: string; events: RuleTraceEvent[] }): React.JSX.Element {
	const theme = useTheme();
	const nodes = React.useMemo(() => buildTraceGraph(domain, events), [domain, events]);
	const { placed, width, height, laneX } = React.useMemo(() => layoutGraph(nodes), [nodes]);

	/* When several upstream replies share one parent they are stacked in the
	 * same lane. Their join lines must not run through the sibling boxes
	 * below them (that reads as server -> server), so those joins leave via
	 * a shared rail in the gap left of the lane. A lone upstream keeps the
	 * direct bottom-center join. */
	const stackedUpstreams = React.useMemo(() => {
		const count = new Map<number, number>();
		for (const n of nodes) {
			if (n.kind === KIND_UPSTREAM) count.set(n.parent, (count.get(n.parent) ?? 0) + 1);
		}
		const stacked = new Set<number>();
		for (const [i, n] of nodes.entries()) {
			if (n.kind === KIND_UPSTREAM && (count.get(n.parent) ?? 0) > 1) stacked.add(i);
		}
		return stacked;
	}, [nodes]);

	const stroke = theme.palette.text.secondary;
	const markerId = React.useId();

	const edges: React.JSX.Element[] = [];
	for (const [i, p] of placed.entries()) {
		if (i === 0) continue;
		const parent = placed[p.node.parent];
		const px = centerX(parent);
		const pBottom = parent.y + parent.h;
		const cx = centerX(p);
		if (p.lane === 0) {
			edges.push(
				<line key={`e${i}`} x1={px} y1={pBottom} x2={px} y2={p.y} stroke={stroke} strokeWidth={1.4} markerEnd={`url(#${markerId})`} />,
			);
		} else if (p.y === parent.y) {
			const midY = p.y + p.h / 2;
			edges.push(
				<line
					key={`e${i}`}
					x1={parent.x + parent.w}
					y1={midY}
					x2={p.x}
					y2={midY}
					stroke={stroke}
					strokeWidth={1.4}
					markerEnd={`url(#${markerId})`}
				/>,
			);
		} else {
			/* elbow via a rail in the gap left of the branch lane, the
			 * same geometry the CLI terminal renderer uses */
			const railX = p.x - 14;
			const outRow = pBottom + BAND_GAP / 2;
			const inRow = p.y - BAND_GAP / 2;
			const d = `M ${px} ${pBottom} L ${px} ${outRow} L ${railX} ${outRow} L ${railX} ${inRow} L ${cx} ${inRow}`;
			edges.push(
				<g key={`e${i}`}>
					<path d={d} fill="none" stroke={stroke} strokeWidth={1.4} />
					<line x1={cx} y1={inRow} x2={cx} y2={p.y} stroke={stroke} strokeWidth={1.4} markerEnd={`url(#${markerId})`} />
				</g>,
			);
		}
		if (p.node.join >= 0) {
			const target = placed[p.node.join];
			const tx = centerX(target);
			const joinRow = target.y - BAND_GAP / 2;
			let d: string;
			if (stackedUpstreams.has(i)) {
				const railX = laneX[p.lane] - 26;
				const midY = p.y + p.h / 2;
				d = `M ${p.x} ${midY} L ${railX} ${midY} L ${railX} ${joinRow} L ${tx} ${joinRow}`;
			} else {
				d = `M ${cx} ${p.y + p.h} L ${cx} ${joinRow} L ${tx} ${joinRow}`;
			}
			edges.push(
				<path
					key={`j${i}`}
					d={d}
					fill="none"
					stroke={stroke}
					strokeWidth={1.4}
					strokeDasharray={p.node.kind === KIND_SIDE ? "4 3" : undefined}
				/>,
			);
		}
	}

	return (
		<Box sx={{ overflowX: "auto", py: 0.5 }}>
			<svg width={Math.max(width, 320)} height={height} style={{ display: "block", margin: "0 auto" }}>
				<defs>
					<marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
						<path d="M0,0 L10,5 L0,10 z" fill={stroke} />
					</marker>
				</defs>
				{edges}
				{placed.map((p, i) => {
					const isAnswer = p.node.l1 === "answer";
					const border = isAnswer ? theme.palette.primary.main : theme.palette.divider;
					return (
						<g key={`n${i}`}>
							<rect
								x={p.x}
								y={p.y}
								width={p.w}
								height={p.h}
								rx={7}
								fill={theme.palette.background.paper}
								stroke={border}
								strokeWidth={isAnswer ? 1.8 : 1.2}
								strokeDasharray={p.node.kind === KIND_SIDE ? "5 3" : undefined}
							/>
							<text
								x={p.x + p.w / 2}
								y={p.y + (p.node.l2 ? 17 : p.h / 2 + 4)}
								textAnchor="middle"
								fontFamily="monospace"
								fontSize={12}
								fontWeight={600}
								fill={theme.palette.text.primary}
							>
								{p.node.l1}
							</text>
							{p.node.l2 && (
								<text
									x={p.x + p.w / 2}
									y={p.y + 32}
									textAnchor="middle"
									fontFamily="monospace"
									fontSize={10.5}
									fill={theme.palette.text.secondary}
								>
									{p.node.l2.length > 44 ? p.node.l2.slice(0, 43) + "…" : p.node.l2}
								</text>
							)}
						</g>
					);
				})}
			</svg>
		</Box>
	);
}

export function TraceActions({ events }: { events: RuleTraceEvent[] }): React.JSX.Element | null {
	const actions: string[] = [];
	for (const ev of events) {
		if (ev.stage !== "match") continue;
		const m = ev.detail.match(/actions:\s*(.+)/);
		if (m) {
			for (const a of m[1].split(",")) {
				const name = a.trim();
				if (name && !actions.includes(name)) actions.push(name);
			}
		}
	}
	if (actions.length === 0) return null;
	return (
		<Stack direction="row" flexWrap="wrap" useFlexGap gap={0.5} alignItems="center">
			{actions.map((a) => (
				<Chip key={a} label={a} size="small" variant="outlined" color="primary" sx={{ fontFamily: "monospace", fontSize: "0.7rem" }} />
			))}
		</Stack>
	);
}

export function TraceEventList({ events }: { events: RuleTraceEvent[] }): React.JSX.Element {
	return (
		<Card variant="outlined" sx={{ p: 1.5 }}>
			<Stack spacing={0.75}>
				{events.map((ev, i) => (
					<Stack key={i} direction="row" spacing={1} alignItems="baseline" sx={{ fontFamily: "monospace", fontSize: "0.76rem" }}>
						<Typography component="span" sx={{ fontFamily: "inherit", fontSize: "inherit", color: "text.secondary", minWidth: 26, textAlign: "right" }}>
							{i + 1}.
						</Typography>
						<Chip label={ev.stage} size="small" variant="outlined" sx={{ fontFamily: "monospace", fontSize: "0.64rem", height: 18 }} />
						<Typography component="span" sx={{ fontFamily: "inherit", fontSize: "inherit", fontWeight: 700, minWidth: 110 }}>
							{ev.action}
							{ev.terminate ? " ⏹" : ""}
						</Typography>
						<Typography component="span" sx={{ fontFamily: "inherit", fontSize: "inherit", color: "text.secondary" }}>
							{ev.rule_name ? `rule=${ev.rule_name} | ` : ""}
							{ev.detail}
						</Typography>
					</Stack>
				))}
			</Stack>
		</Card>
	);
}
