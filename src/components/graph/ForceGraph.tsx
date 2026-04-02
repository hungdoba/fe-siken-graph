'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import * as d3 from 'd3';
import type { FlatLink, FlatNode, HighlightSets, Node, Tooltip } from '@/types';
import {
  computeScore,
  scoreColorHex,
  nodeRadius,
  findPath,
  getAllDescendantIds,
} from '@/lib/graphUtils';

interface ForceGraphProps {
  root: Node;
  selectedId: string | null;
  hoveredId: string | null;
  onSelectNode: (id: string) => void;
  onHoverNode: (id: string | null) => void;
  onContextMenu: (e: MouseEvent, nodeId: string) => void;
  onDrillDown: (nodeId: string) => void;
  resetViewSignal: number;
  redrawSignal: number;
  dark: boolean;
}

const RING_RADII = [0, 160, 320, 490, 660];

/** Captures tree identity and display labels so language switches re-render nodes. */
function structuralKey(node: Node): string {
  const kids = node.collapsed ? [] : node.children ?? [];
  return `${node.id}:${node.name}:${node.collapsed}[${kids
    .map(structuralKey)
    .join(',')}]`;
}

function flattenTree(
  node: Node,
  depth: number,
  nodes: FlatNode[],
  links: FlatLink[],
  parentId: string | null
) {
  const score = computeScore(node);
  const flat: FlatNode = {
    id: node.id,
    name: node.name,
    current: node.current,
    total: node.total,
    confidence: node.confidence,
    coverage: node.coverage,
    collapsed: node.collapsed,
    depth,
    hasChildren: !!(node.children && node.children.length > 0),
    score,
    r: nodeRadius(depth),
    parentId,
    note: node.note,
  };
  nodes.push(flat);
  if (parentId) {
    links.push({
      source: parentId,
      target: node.id,
      sourceId: parentId,
      targetId: node.id,
    });
  }
  if (node.children && !node.collapsed) {
    for (const child of node.children) {
      flattenTree(child, depth + 1, nodes, links, node.id);
    }
  }
}

function computeHighlights(
  root: Node,
  selectedId: string | null,
  hoveredId: string | null
): HighlightSets {
  const selectedAncestors = new Set(
    selectedId ? findPath(root, selectedId) ?? [] : []
  );
  const hoveredAncestors = new Set(
    hoveredId ? findPath(root, hoveredId) ?? [] : []
  );
  const selectedDescendants = selectedId
    ? getAllDescendantIds(root, selectedId)
    : new Set<string>();
  const hoveredDescendants = hoveredId
    ? getAllDescendantIds(root, hoveredId)
    : new Set<string>();
  return {
    selectedAncestors,
    hoveredAncestors,
    selectedDescendants,
    hoveredDescendants,
    selectedHighlight: new Set([...selectedAncestors, ...selectedDescendants]),
    hoveredHighlight: new Set([...hoveredAncestors, ...hoveredDescendants]),
  };
}

function getThemeColors(dark: boolean) {
  return {
    bgColor: dark ? '#1a2030' : '#f5f6fa',
    hoverBg: dark ? '#232a3a' : '#e8ecf8',
    descBg: dark ? '#1e2535' : '#edf0fb',
  };
}

function getBorderColor(
  d: FlatNode,
  selectedId: string | null,
  hoveredId: string | null,
  {
    selectedDescendants,
    selectedAncestors,
    hoveredDescendants,
    hoveredAncestors,
  }: HighlightSets,
  dark: boolean
): string {
  if (d.id === selectedId) return dark ? '#4f8ef7' : '#3b72f0';
  if (selectedDescendants.has(d.id)) return dark ? '#4f8ef7aa' : '#3b72f0aa';
  if (selectedAncestors.has(d.id)) return dark ? '#4f8ef766' : '#3b72f066';
  if (d.id === hoveredId) return dark ? '#7c6bff' : '#6c55f5';
  if (hoveredDescendants.has(d.id)) return dark ? '#7c6bffaa' : '#6c55f5aa';
  if (hoveredAncestors.has(d.id)) return dark ? '#7c6bff66' : '#6c55f566';
  return dark ? '#232a3a' : '#dde1ed';
}

function applyGraphVisuals(
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  root: Node,
  selectedId: string | null,
  hoveredId: string | null,
  dark: boolean,
  liveById?: Map<string, FlatNode>
) {
  const highlights = computeHighlights(root, selectedId, hoveredId);
  const {
    selectedHighlight,
    hoveredHighlight,
    selectedDescendants,
    hoveredDescendants,
  } = highlights;
  const { bgColor, hoverBg, descBg } = getThemeColors(dark);

  svg
    .select<SVGGElement>('#links-group')
    .selectAll<SVGLineElement, FlatLink>('line')
    .attr('stroke-width', (d) => {
      const s = (d.source as FlatNode).id;
      const t = (d.target as FlatNode).id;
      return (selectedHighlight.has(s) && selectedHighlight.has(t)) ||
        (hoveredHighlight.has(s) && hoveredHighlight.has(t))
        ? 0.5
        : 1;
    })
    .attr('stroke', (d) => {
      const s = (d.source as FlatNode).id;
      const t = (d.target as FlatNode).id;
      const isSelDesc =
        selectedDescendants.has(s) || selectedDescendants.has(t);
      const isHovDesc = hoveredDescendants.has(s) || hoveredDescendants.has(t);
      if (selectedHighlight.has(s) && selectedHighlight.has(t))
        return isSelDesc
          ? dark
            ? '#27ae60'
            : '#2fa86e'
          : dark
          ? '#4f8ef7'
          : '#3b72f0';
      if (hoveredHighlight.has(s) && hoveredHighlight.has(t))
        return isHovDesc
          ? dark
            ? '#2ecc71'
            : '#27c96a'
          : dark
          ? '#7c6bff'
          : '#6c55f5';
      return dark ? '#2d3650' : '#c4cce0';
    })
    .attr('stroke-opacity', (d) => {
      const s = (d.source as FlatNode).id;
      const t = (d.target as FlatNode).id;
      return (selectedHighlight.has(s) && selectedHighlight.has(t)) ||
        (hoveredHighlight.has(s) && hoveredHighlight.has(t))
        ? 0.85
        : 0.35;
    });

  let resolvedLiveById = liveById;
  if (!resolvedLiveById) {
    const liveNodes: FlatNode[] = [];
    flattenTree(root, 0, liveNodes, [], null);
    resolvedLiveById = new Map(liveNodes.map((n) => [n.id, n]));
  }
  const _liveById = resolvedLiveById;

  svg
    .select<SVGGElement>('#nodes-group')
    .selectAll<SVGGElement, FlatNode>('g.node')
    .each(function (d) {
      const g = d3.select<SVGGElement, FlatNode>(this);

      const live = _liveById.get(d.id);
      if (live) {
        d.score = live.score;
        d.name = live.name;
        d.current = live.current;
        d.total = live.total;
        d.confidence = live.confidence;
        d.coverage = live.coverage;
        d.note = live.note;
      }

      const color = scoreColorHex(d.score, dark);
      const isSelected = d.id === selectedId;
      const isHovered = d.id === hoveredId;
      const isDescOfSel = selectedDescendants.has(d.id);
      const isDescOfHov = hoveredDescendants.has(d.id);
      const isHighlighted =
        selectedHighlight.has(d.id) || hoveredHighlight.has(d.id);
      const borderCol = getBorderColor(
        d,
        selectedId,
        hoveredId,
        highlights,
        dark
      );

      g.select<SVGCircleElement>('circle.bg')
        .attr('r', d.r)
        .attr(
          'fill',
          isHovered ? hoverBg : isDescOfSel || isDescOfHov ? descBg : bgColor
        )
        .attr('stroke', borderCol)
        .attr(
          'stroke-width',
          isSelected || isHovered ? 2.5 : isHighlighted ? 2 : 1.5
        );

      const coverage = Math.max(0, Math.min(1, d.coverage ?? 0));
      const outerR = d.r + 2;
      let coveragePath = '';
      if (coverage > 0) {
        const coverageAngle = coverage * Math.PI * 2;
        if (coverage >= 1) {
          coveragePath = `M 0 ${-outerR} A ${outerR} ${outerR} 0 1 1 ${-0.001} ${-outerR}`;
        } else {
          const x = outerR * Math.sin(coverageAngle);
          const y = -outerR * Math.cos(coverageAngle);
          coveragePath = `M 0 ${-outerR} A ${outerR} ${outerR} 0 ${
            coverageAngle > Math.PI ? 1 : 0
          } 1 ${x} ${y}`;
        }
      }
      g.select<SVGPathElement>('path.coverage')
        .attr('d', coveragePath)
        .attr('stroke', dark ? '#9aa7c2' : '#8f98ad')
        .attr(
          'stroke-width',
          isSelected || isHovered ? 2.25 : isHighlighted ? 2 : 1.75
        )
        .attr('stroke-opacity', isSelected || isHovered ? 0.95 : 0.8);

      const confidence = Math.max(0, Math.min(1, d.score));
      const r = d.r - 4;
      let arcPath = '';
      if (confidence > 0) {
        const angle = confidence * Math.PI * 2;
        if (confidence >= 1) {
          arcPath = `M 0 ${-r} A ${r} ${r} 0 1 1 ${-0.001} ${-r}`;
        } else {
          const x = r * Math.sin(angle);
          const y = -r * Math.cos(angle);
          arcPath = `M 0 ${-r} A ${r} ${r} 0 ${
            angle > Math.PI ? 1 : 0
          } 1 ${x} ${y}`;
        }
      }
      g.select<SVGPathElement>('path.arc')
        .attr('d', arcPath)
        .attr('stroke', color)
        .attr(
          'stroke-width',
          isSelected || isHovered ? 3.5 : isHighlighted ? 3 : 2.5
        );

      g.select<SVGCircleElement>('circle.fill')
        .attr('r', d.r - 5)
        .attr(
          'fill',
          color + (isSelected || isHovered ? '33' : isHighlighted ? '22' : '15')
        );

      const pct = Math.round(d.score * 100);
      g.select<SVGTextElement>('text.node-label')
        .text(d.depth >= 2 && !isSelected ? '' : `${pct}%`)
        .attr('y', d.hasChildren ? -4 : 0)
        .attr('font-size', d.depth === 0 ? 10 : 8)
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('font-weight', '600')
        .attr('fill', color);

      const maxChars = d.depth === 0 ? 14 : d.depth === 1 ? 12 : 10;

      const raw = d.name
        .replace(/^(\d+-)+\d+_/, '')
        .replace(/^\d+\.\d*_?/, '')
        .replace(/^\d+_/, '');

      const shortName =
        raw.length > maxChars ? raw.slice(0, maxChars - 1) + '…' : raw;
      g.select<SVGTextElement>('text.node-name')
        .text(shortName)
        .attr('y', d.r + 12)
        .attr('font-size', d.depth === 0 ? 10 : d.depth === 1 ? 9 : 8)
        .attr('font-family', 'JetBrains Mono, monospace')
        .attr('font-weight', isSelected ? '600' : '400')
        .attr('fill', dark ? '#ffffff' : '#000000');

      g.select<SVGTextElement>('text.badge')
        .text(d.collapsed && d.hasChildren ? '+' : '')
        .attr('y', d.r - 5)
        .attr('x', d.r - 5)
        .attr('font-size', 9)
        .attr('font-weight', '700')
        .attr('fill', dark ? '#4f8ef7' : '#3b72f0');
    });
}

function placeRadialPositions(
  rootId: string,
  nodeById: Map<string, FlatNode>,
  existingById: Map<string, FlatNode>,
  childrenOf: Map<string, string[]>
) {
  function place(id: string, a0: number, a1: number) {
    const n = nodeById.get(id);
    if (!n) return;
    const angle = (a0 + a1) / 2;
    const r = RING_RADII[n.depth] ?? n.depth * 160;
    n.targetX = r * Math.cos(angle);
    n.targetY = r * Math.sin(angle);
    const ex = existingById.get(id);
    if (ex?.x !== undefined && ex?.y !== undefined) {
      n.x = ex.x;
      n.y = ex.y;
      n.vx = ex.vx;
      n.vy = ex.vy;
    } else {
      n.x = n.targetX;
      n.y = n.targetY;
    }
    const kids = childrenOf.get(id) ?? [];
    if (!kids.length) return;
    const step = (a1 - a0) / kids.length;
    kids.forEach((kid, i) => place(kid, a0 + i * step, a0 + (i + 1) * step));
  }
  place(rootId, -Math.PI, Math.PI);
}

export default function ForceGraph({
  root,
  selectedId,
  hoveredId,
  onSelectNode,
  onHoverNode,
  onContextMenu,
  onDrillDown,
  resetViewSignal,
  redrawSignal,
  dark,
}: ForceGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<d3.Simulation<FlatNode, FlatLink> | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const nodesRef = useRef<FlatNode[]>([]);
  const structKeyRef = useRef<string | null>(null);
  const liveByIdRef = useRef<Map<string, FlatNode>>(new Map());
  const selectedIdRef = useRef(selectedId);
  const hoveredIdRef = useRef(hoveredId);
  const darkRef = useRef(dark);
  const tooltipDivRef = useRef<HTMLDivElement>(null);
  const tooltipVisibleRef = useRef(false);

  const [tooltipVisible, setTooltipVisible] = useState(false);

  const showTooltip = useCallback(
    (x: number, y: number, name: string, note: string) => {
      const el = tooltipDivRef.current;
      if (!el) return;
      el.style.left = `${x + 14}px`;
      el.style.top = `${y - 8}px`;
      el.querySelector<HTMLDivElement>('.tt-note')!.textContent = note;
      if (!tooltipVisibleRef.current) {
        tooltipVisibleRef.current = true;
        setTooltipVisible(true);
      }
    },
    []
  );

  const hideTooltip = useCallback(() => {
    if (tooltipVisibleRef.current) {
      tooltipVisibleRef.current = false;
      setTooltipVisible(false);
    }
  }, []);

  const getSize = useCallback(() => {
    if (!containerRef.current) return { w: 800, h: 600 };
    const rect = containerRef.current.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }, []);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    hoveredIdRef.current = hoveredId;
  }, [hoveredId]);

  useEffect(() => {
    darkRef.current = dark;
  }, [dark]);

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    const { w, h } = getSize();
    svg.attr('width', w).attr('height', h);

    svg.selectAll('*').remove();
    svg.on('.zoom', null);

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.05, 4])
      .on('zoom', (event) => {
        svg
          .select<SVGGElement>('#zoom-group')
          .attr('transform', event.transform.toString());
      });
    zoomRef.current = zoom;
    svg.call(zoom);
    svg.on('contextmenu', (e) => e.preventDefault());

    const zg = svg.append('g').attr('id', 'zoom-group');
    zg.append('g').attr('id', 'links-group');
    zg.append('g').attr('id', 'nodes-group');

    svg.call(zoom.transform, d3.zoomIdentity.translate(w / 2, h / 2));

    structKeyRef.current = null;
    nodesRef.current = [];

    return () => {
      simRef.current?.stop();
      svg.selectAll('*').remove();
      svg.on('.zoom', null);
      structKeyRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!zoomRef.current || !svgRef.current) return;
    const { w, h } = getSize();
    d3.select(svgRef.current)
      .transition()
      .duration(600)
      .call(zoomRef.current.transform, d3.zoomIdentity.translate(w / 2, h / 2));
  }, [resetViewSignal, getSize]);

  useEffect(() => {
    if (!svgRef.current) return;

    if (redrawSignal > 0) nodesRef.current = [];

    const newStructKey = structuralKey(root);

    if (
      structKeyRef.current !== null &&
      newStructKey === structKeyRef.current &&
      redrawSignal === 0
    ) {
      const liveNodes: FlatNode[] = [];
      flattenTree(root, 0, liveNodes, [], null);
      liveByIdRef.current = new Map(liveNodes.map((n) => [n.id, n]));
      applyGraphVisuals(
        d3.select(svgRef.current),
        root,
        selectedIdRef.current,
        hoveredIdRef.current,
        darkRef.current,
        liveByIdRef.current
      );
      return;
    }

    structKeyRef.current = newStructKey;
    const svg = d3.select(svgRef.current);
    if (svg.select('#nodes-group').empty()) return;

    const newNodes: FlatNode[] = [];
    const newLinks: FlatLink[] = [];
    flattenTree(root, 0, newNodes, newLinks, null);

    liveByIdRef.current = new Map(newNodes.map((n) => [n.id, n]));

    const existingById = new Map(nodesRef.current.map((n) => [n.id, n]));
    const childrenOf = new Map<string, string[]>();
    for (const lnk of newLinks) {
      const srcId =
        typeof lnk.source === 'string'
          ? lnk.source
          : (lnk.source as FlatNode).id;
      const tgtId =
        typeof lnk.target === 'string'
          ? lnk.target
          : (lnk.target as FlatNode).id;
      if (!childrenOf.has(srcId)) childrenOf.set(srcId, []);
      childrenOf.get(srcId)!.push(tgtId);
    }
    const nodeById = new Map(newNodes.map((n) => [n.id, n]));
    const rootNode = newNodes.find((n) => n.depth === 0);
    if (rootNode)
      placeRadialPositions(rootNode.id, nodeById, existingById, childrenOf);
    nodesRef.current = newNodes;

    simRef.current?.stop();

    const sim = d3
      .forceSimulation<FlatNode, FlatLink>(newNodes)
      .force(
        'link',
        d3
          .forceLink<FlatNode, FlatLink>(newLinks)
          .id((d) => d.id)
          .distance((l) => {
            const src = l.source as FlatNode;
            const tgt = l.target as FlatNode;
            const dr =
              (RING_RADII[tgt.depth] ?? tgt.depth * 160) -
              (RING_RADII[src.depth] ?? src.depth * 160);
            return Math.max(dr * 0.85, (src.r + tgt.r) * 1.5 + 10);
          })
          .strength(0.5)
      )
      .force(
        'charge',
        d3
          .forceManyBody()
          .strength((d) => -(d as FlatNode).r * 28)
          .distanceMin(10)
          .distanceMax(400)
      )
      .force(
        'collision',
        d3
          .forceCollide<FlatNode>()
          .radius((d) => d.r + 20)
          .strength(0.9)
          .iterations(3)
      )
      .force(
        'radial',
        d3
          .forceRadial<FlatNode>(
            (d) => RING_RADII[d.depth] ?? d.depth * 160,
            0,
            0
          )
          .strength((d) => (d.depth === 0 ? 0 : 0.7))
      )
      .force(
        'x-order',
        d3
          .forceX<FlatNode>((d) => d.targetX ?? 0)
          .strength((d) => (d.depth === 0 ? 0 : 0.12))
      )
      .force(
        'y-order',
        d3
          .forceY<FlatNode>((d) => d.targetY ?? 0)
          .strength((d) => (d.depth === 0 ? 0 : 0.12))
      )
      .alphaDecay(0.05)
      .velocityDecay(0.45);

    sim.on('end', () => sim.stop());

    simRef.current = sim;

    // Links
    const linkSel = svg
      .select<SVGGElement>('#links-group')
      .selectAll<SVGLineElement, FlatLink>('line')
      .data(newLinks, (d) => `${d.sourceId}-${d.targetId}`);
    linkSel.exit().remove();
    const linkMerge = linkSel.enter().append('line').merge(linkSel);

    // Nodes
    const nodeSel = svg
      .select<SVGGElement>('#nodes-group')
      .selectAll<SVGGElement, FlatNode>('g.node')
      .data(newNodes, (d) => d.id);
    nodeSel.exit().transition().duration(200).attr('opacity', 0).remove();

    const nodeEnter = nodeSel
      .enter()
      .append('g')
      .attr('class', 'node')
      .attr('opacity', 0);
    nodeEnter.append('circle').attr('class', 'bg');
    nodeEnter
      .append('path')
      .attr('class', 'coverage')
      .attr('fill', 'none')
      .attr('stroke-linecap', 'round');
    nodeEnter
      .append('path')
      .attr('class', 'arc')
      .attr('fill', 'none')
      .attr('stroke-linecap', 'round');
    nodeEnter.append('circle').attr('class', 'fill');
    nodeEnter
      .append('text')
      .attr('class', 'node-label')
      .attr('text-anchor', 'middle')
      .style('pointer-events', 'none')
      .style('user-select', 'none');
    nodeEnter
      .append('text')
      .attr('class', 'node-name')
      .attr('text-anchor', 'middle')
      .style('pointer-events', 'none')
      .style('user-select', 'none');
    nodeEnter
      .append('text')
      .attr('class', 'badge')
      .attr('text-anchor', 'middle')
      .style('pointer-events', 'none');
    nodeEnter.transition().duration(300).attr('opacity', 1);

    const nodeMerge = nodeEnter.merge(nodeSel);

    const drag = d3
      .drag<SVGGElement, FlatNode>()
      .on('start', (event, d) => {
        if (!event.active) sim.alphaTarget(0.1).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) sim.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });
    nodeMerge.call(drag);

    const clickTimerRef = {
      current: null as ReturnType<typeof setTimeout> | null,
    };

    nodeMerge
      .on('click', (event, d) => {
        event.stopPropagation();
        if (clickTimerRef.current) {
          clearTimeout(clickTimerRef.current);
          clickTimerRef.current = null;
          if (d.hasChildren) onDrillDown(d.id);
        } else {
          clickTimerRef.current = setTimeout(() => {
            clickTimerRef.current = null;
            onSelectNode(d.id);
          }, 220);
        }
      })
      .on('contextmenu', (event, d) => {
        event.preventDefault();
        event.stopPropagation();
        onContextMenu(event as MouseEvent, d.id);
      })
      .on('mouseenter', (event: MouseEvent, d) => {
        onHoverNode(d.id);
        if (d.note?.trim()) {
          const [mx, my] = d3.pointer(event, containerRef.current!);
          showTooltip(mx, my, d.name, d.note.trim());
        }
      })
      .on('mousemove', (event: MouseEvent, d) => {
        if (d.note?.trim()) {
          const [mx, my] = d3.pointer(event, containerRef.current!);
          showTooltip(mx, my, d.name, d.note.trim());
        }
      })
      .on('mouseleave', () => {
        onHoverNode(null);
        hideTooltip();
      })
      .style('cursor', 'pointer');

    applyGraphVisuals(
      svg,
      root,
      selectedIdRef.current,
      hoveredIdRef.current,
      darkRef.current,
      liveByIdRef.current
    );

    sim.on('tick', () => {
      linkMerge
        .attr('x1', (d) => (d.source as FlatNode).x ?? 0)
        .attr('y1', (d) => (d.source as FlatNode).y ?? 0)
        .attr('x2', (d) => (d.target as FlatNode).x ?? 0)
        .attr('y2', (d) => (d.target as FlatNode).y ?? 0);
      nodeMerge.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });

    return () => {
      sim.stop();
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, dark, redrawSignal]);

  // ── Visual-only repaints (selection / hover / dark mode) ───────────────────
  useEffect(() => {
    if (!svgRef.current || structKeyRef.current === null) return;
    applyGraphVisuals(
      d3.select(svgRef.current),
      root,
      selectedId,
      hoveredId,
      dark,
      liveByIdRef.current
    );
  }, [selectedId, hoveredId, root, dark]);

  // ── Resize observer ────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !svgRef.current) return;
    const obs = new ResizeObserver(() => {
      const { w, h } = getSize();
      d3.select(svgRef.current!).attr('width', w).attr('height', h);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [getSize]);

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-hidden bg-(--graph-bg) relative"
    >
      <div className="absolute inset-0 graph-dots opacity-60 pointer-events-none" />
      <svg
        ref={svgRef}
        className="w-full h-full block"
        style={{ willChange: 'transform' }}
      />
      <div
        ref={tooltipDivRef}
        className="absolute max-w-60 px-2.5 py-1.75 rounded-lg pointer-events-none z-50 backdrop-blur-sm"
        style={{
          display: tooltipVisible ? 'block' : 'none',
          background: dark ? '#1a2030ee' : '#ffffffee',
          border: `1px solid ${dark ? '#2d3650' : '#dde1ed'}`,
          boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
        }}
      >
        <div className="text-[9px] font-bold tracking-[0.08em] text-ink-3 mb-1 font-mono uppercase">
          NOTE
        </div>
        <div className="tt-note text-[11px] text-ink-2 font-mono leading-[1.6] whitespace-pre-wrap wrap-break-word" />
      </div>
    </div>
  );
}
