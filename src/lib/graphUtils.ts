import type { Node } from '@/types';

export function findNode(root: Node, id: string): Node | null {
  if (root.id === id) return root;
  if (!root.children) return null;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(root: Node, id: string): Node | null {
  if (!root.children) return null;
  for (const child of root.children) {
    if (child.id === id) return root;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

/** Returns the path of node IDs from root to the given id (inclusive), or null if not found */
export function findPath(root: Node, id: string): string[] | null {
  if (root.id === id) return [root.id];
  if (!root.children) return null;
  for (const child of root.children) {
    const path = findPath(child, id);
    if (path) return [root.id, ...path];
  }
  return null;
}

/** Returns the path of nodes from root to the given id */
export function findNodePath(root: Node, id: string): Node[] | null {
  if (root.id === id) return [root];
  if (!root.children) return null;
  for (const child of root.children) {
    const path = findNodePath(child, id);
    if (path) return [root, ...path];
  }
  return null;
}

/** Returns ratio 0..1 recursively averaging all leaf nodes */
export function computeScore(node: Node): number {
  if (!node.children || node.children.length === 0) {
    if (typeof node.confidence === 'number') {
      return Math.max(0, Math.min(1, node.confidence));
    }
    return node.total > 0 ? node.current / node.total : 0;
  }
  const scores = node.children.map(computeScore);
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

export function scoreColor(score: number): string {
  if (score === 0) return 'var(--color-none)';
  if (score < 0.4) return 'var(--color-low)';
  if (score < 0.7) return 'var(--color-mid)';
  if (score < 0.9) return 'var(--color-good)';
  return 'var(--color-full)';
}

export function scoreColorHex(score: number, dark: boolean): string {
  if (dark) {
    if (score === 0) return '#1e2535';
    if (score < 0.4) return '#c0392b';
    if (score < 0.7) return '#e67e22';
    if (score < 0.9) return '#27ae60';
    return '#2ecc71';
  } else {
    if (score === 0) return '#cbd2e8';
    if (score < 0.4) return '#e05252';
    if (score < 0.7) return '#e8913a';
    if (score < 0.9) return '#2fa86e';
    return '#27c96a';
  }
}

/** Returns all descendant IDs of the given node (not including the node itself) */
export function getAllDescendantIds(root: Node, id: string): Set<string> {
  const node = findNode(root, id);
  if (!node) return new Set();
  const ids = new Set<string>();
  function collect(n: Node) {
    if (!n.children) return;
    for (const child of n.children) {
      ids.add(child.id);
      collect(child);
    }
  }
  collect(node);
  return ids;
}

export function getAllNodes(root: Node): Node[] {
  const result: Node[] = [];
  const stack: Node[] = [root];
  while (stack.length) {
    const node = stack.pop()!;
    result.push(node);
    if (node.children) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
    }
  }
  return result;
}

export function getLeafNodes(root: Node): Node[] {
  if (!root.children || root.children.length === 0) return [root];
  return root.children.flatMap(getLeafNodes);
}

export function getDepth(root: Node, id: string, depth = 0): number {
  if (root.id === id) return depth;
  if (!root.children) return -1;
  for (const child of root.children) {
    const d = getDepth(child, id, depth + 1);
    if (d >= 0) return d;
  }
  return -1;
}

export function nodeRadius(depth: number): number {
  if (depth === 0) return 36;
  if (depth === 1) return 26;
  if (depth === 2) return 18;
  return 12;
}

export function generateId(): string {
  return 'node-' + Math.random().toString(36).slice(2, 10);
}

export function cloneTree(node: Node): Node {
  return {
    ...node,
    children: node.children ? node.children.map(cloneTree) : undefined,
  };
}

/** Returns the maximum depth of the tree (root = 0) */
export function getTreeDepth(node: Node, depth = 0): number {
  if (!node.children || node.children.length === 0) return depth;
  return Math.max(...node.children.map((c) => getTreeDepth(c, depth + 1)));
}

/**
 * Collapse nodes so only depths 0..maxDepth are visible.
 * Nodes AT maxDepth get collapsed=true (hiding their children).
 * Nodes BELOW maxDepth get collapsed=false.
 */
export function setCollapsedByDepth(
  node: Node,
  maxDepth: number,
  depth = 0
): Node {
  const shouldCollapse = depth >= maxDepth;
  return {
    ...node,
    collapsed: shouldCollapse,
    children: node.children
      ? node.children.map((c) => setCollapsedByDepth(c, maxDepth, depth + 1))
      : undefined,
  };
}

/** Recursively set collapsed=true/false on every node except the root itself */
export function setAllCollapsed(node: Node, collapsed: boolean): Node {
  return {
    ...node,
    children: node.children
      ? node.children.map((c) => setAllCollapsedAll(c, collapsed))
      : undefined,
  };
}

function setAllCollapsedAll(node: Node, collapsed: boolean): Node {
  return {
    ...node,
    collapsed,
    children: node.children
      ? node.children.map((c) => setAllCollapsedAll(c, collapsed))
      : undefined,
  };
}

export function updateNode(
  root: Node,
  id: string,
  updates: Partial<Node>
): Node {
  if (root.id === id) return { ...root, ...updates };
  if (!root.children) return root;
  return {
    ...root,
    children: root.children.map((c) => updateNode(c, id, updates)),
  };
}

export function deleteNode(root: Node, id: string): Node {
  if (!root.children) return root;
  return {
    ...root,
    children: root.children
      .filter((c) => c.id !== id)
      .map((c) => deleteNode(c, id)),
  };
}

export function addChild(root: Node, parentId: string, child: Node): Node {
  if (root.id === parentId) {
    return { ...root, children: [...(root.children || []), child] };
  }
  if (!root.children) return root;
  return {
    ...root,
    children: root.children.map((c) => addChild(c, parentId, child)),
  };
}
