export interface Node {
  id: string;
  name: string;
  current: number;
  total: number;
  confidence?: number;
  coverage?: number;
  collapsed: boolean;
  note?: string;
  children?: Node[];
}

export interface GraphData {
  graphName: string;
  root: Node;
  questionAnswers?: QuestionAnswerMap;
}

export type FeLanguage = 'ja' | 'vi';

export interface QuestionChoice {
  label: string;
  text: string;
  img?: string | null;
}

export interface QuestionItem {
  id: string;
  no: number;
  title: string;
  source?: string;
  questionText: string;
  questionImages: string[];
  choices: QuestionChoice[];
  answer?: string;
  explanation?: string;
  explanationImages: string[];
}

export type QuestionBank = Record<string, QuestionItem[]>;
export type QuestionAnswerMap = Record<string, string>;

export type Theme = 'light' | 'dark';

export interface FlatNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  current: number;
  total: number;
  confidence?: number;
  coverage?: number;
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
