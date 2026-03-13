export interface Node {
  id: string;
  name: string;
  current: number;
  total: number;
  collapsed: boolean;
  note?: string;
  children?: Node[];
}

export interface GraphData {
  graphName: string;
  root: Node;
}

export type Theme = 'light' | 'dark';

export interface FlatNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  current: number;
  total: number;
  collapsed: boolean;
  depth: number;
  hasChildren: boolean;
  score: number;
  r: number;
  parentId: string | null;
  note?: string;
  targetX?: number;
  targetY?: number;
}

export interface Tooltip {
  x: number;
  y: number;
  name: string;
  note: string;
}

export interface FlatLink extends d3.SimulationLinkDatum<FlatNode> {
  source: FlatNode | string;
  target: FlatNode | string;
  sourceId: string;
  targetId: string;
}

export interface HighlightSets {
  selectedAncestors: Set<string>;
  hoveredAncestors: Set<string>;
  selectedDescendants: Set<string>;
  hoveredDescendants: Set<string>;
  selectedHighlight: Set<string>;
  hoveredHighlight: Set<string>;
}
