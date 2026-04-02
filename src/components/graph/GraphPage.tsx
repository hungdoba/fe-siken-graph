'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import type {
  Node,
  GraphData,
  Theme,
  QuestionAnswerMap,
  FeLanguage,
} from '@/types';
import {
  updateNode,
  deleteNode,
  addChild,
  findNode,
  setCollapsedByDepth,
  getTreeDepth,
} from '@/lib/graphUtils';
import { initSync, pullSync, pushSync } from '@/lib/syncApi';
import { normalizeSyncCode } from '@/lib/syncCode';
import {
  buildFeSikenBundle,
  isFeSikenGraphData,
  type FeSikenBundle,
} from '@/lib/feGraphAdapter';
import Header from './Header';
import Sidebar from '@/components/graph/Sidebar';
import ContextMenu from './ContextMenu';
import AddNodeModal from './AddNodeModal';
import feSikenData from '@/data/fe_siken_full.json';
import feSikenTranslatedData from '@/data/fe_siken_full.translated.json';

const ForceGraph = dynamic(() => import('./ForceGraph'), {
  ssr: false,
  loading: () => (
    <div
      className="flex-1 min-w-0 overflow-hidden bg-(--graph-bg)"
      aria-hidden="true"
    />
  ),
});

const STORAGE_KEY = 'progress-graph';
const THEME_KEY = 'progress-graph-theme';
const LANGUAGE_KEY = 'progress-graph-language';
const SYNC_CODE_KEY = 'progress-graph-sync-code';
const LOCAL_UPDATED_AT_KEY = 'progress-graph-updated-at';
const QUESTION_ANSWERS_KEY = 'progress-graph-question-answers';
const COLLAPSED_STATE_KEY = 'progress-graph-collapsed-state';

type SyncStatus = 'off' | 'syncing' | 'synced' | 'error';

const FE_GRAPH_NAME: Record<FeLanguage, string> = {
  ja: 'FE試験',
  vi: 'Kỳ thi FE',
};

function localizeBundle(
  bundle: FeSikenBundle,
  language: FeLanguage
): FeSikenBundle {
  return {
    ...bundle,
    graphData: {
      ...bundle.graphData,
      graphName: FE_GRAPH_NAME[language],
    },
  };
}

const FE_BUNDLES = {
  ja: localizeBundle(buildFeSikenBundle(feSikenData), 'ja'),
  vi: localizeBundle(buildFeSikenBundle(feSikenTranslatedData), 'vi'),
} as const;

function readStoredLanguage(): FeLanguage {
  if (typeof window === 'undefined') return 'ja';

  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    return stored === 'vi' ? 'vi' : 'ja';
  } catch {
    return 'ja';
  }
}

function scoreLanguageMatch(node: Node, templateNode: Node): number {
  let score = node.name === templateNode.name ? 1 : 0;
  const templateChildrenById = new Map(
    (templateNode.children ?? []).map((child) => [child.id, child] as const)
  );

  for (const child of node.children ?? []) {
    const templateChild = templateChildrenById.get(child.id);
    if (!templateChild) continue;
    score += scoreLanguageMatch(child, templateChild);
  }

  return score;
}

function detectFeLanguage(graphData: GraphData): FeLanguage {
  const jaScore = scoreLanguageMatch(
    graphData.root,
    FE_BUNDLES.ja.graphData.root
  );
  const viScore = scoreLanguageMatch(
    graphData.root,
    FE_BUNDLES.vi.graphData.root
  );

  return viScore > jaScore ? 'vi' : 'ja';
}

function isFeRootGraph(graphData: GraphData): boolean {
  return graphData?.root?.id === 'fe-root';
}

function mergeLanguageTree(baseNode: Node, templateNode: Node): Node {
  const templateChildrenById = new Map(
    (templateNode.children ?? []).map((child) => [child.id, child] as const)
  );

  const nextChildren = baseNode.children?.map((child) => {
    const templateChild = templateChildrenById.get(child.id);
    return templateChild ? mergeLanguageTree(child, templateChild) : child;
  });

  return {
    ...baseNode,
    name: templateNode.name,
    children:
      nextChildren && nextChildren.length > 0
        ? nextChildren
        : baseNode.children,
  };
}

function applyLanguageToGraphData(
  baseGraph: GraphData,
  templateGraph: GraphData,
  language: FeLanguage
): GraphData {
  const shouldLocalizeName =
    baseGraph.graphName === FE_GRAPH_NAME.ja ||
    baseGraph.graphName === FE_GRAPH_NAME.vi;

  return {
    ...baseGraph,
    graphName: shouldLocalizeName
      ? FE_GRAPH_NAME[language]
      : baseGraph.graphName,
    root: mergeLanguageTree(baseGraph.root, templateGraph.root),
  };
}

function getQuestionTypeMetrics(
  nodeId: string,
  answers: QuestionAnswerMap,
  questionBank: Record<string, Array<{ id: string; answer?: string }>>
): { confidence: number; coverage: number } {
  const questions = questionBank[nodeId] ?? [];
  const total = questions.length;
  if (total === 0) {
    return { confidence: 0, coverage: 0 };
  }

  let answered = 0;
  let correct = 0;
  for (const q of questions) {
    const picked = answers[q.id]?.trim();
    if (!picked) continue;
    answered += 1;
    if (q.answer && picked === q.answer.trim()) {
      correct += 1;
    }
  }

  const rawConfidence = answered > 0 ? correct / answered : 0;
  const confidence =
    answered > 0 && rawConfidence > 0 ? rawConfidence : answered > 0 ? 0.01 : 0;

  return {
    confidence,
    coverage: answered / total,
  };
}

function applyQuestionTypeMetrics(
  root: Node,
  answers: QuestionAnswerMap,
  questionBank: Record<string, Array<{ id: string; answer?: string }>>,
  targetNodeId?: string
): Node {
  if (targetNodeId) {
    const { confidence, coverage } = getQuestionTypeMetrics(
      targetNodeId,
      answers,
      questionBank
    );
    return updateNode(root, targetNodeId, { confidence, coverage });
  }

  let nextRoot = root;
  for (const nodeId of Object.keys(questionBank)) {
    const { confidence, coverage } = getQuestionTypeMetrics(
      nodeId,
      answers,
      questionBank
    );
    nextRoot = updateNode(nextRoot, nodeId, { confidence, coverage });
  }
  return nextRoot;
}

function collectCollapsedState(node: Node, acc: Record<string, boolean>) {
  acc[node.id] = node.collapsed;
  if (!node.children) return;
  for (const child of node.children) {
    collectCollapsedState(child, acc);
  }
}

function applyCollapsedState(
  node: Node,
  collapsedById: Record<string, boolean>
): Node {
  const hasOverride = Object.prototype.hasOwnProperty.call(
    collapsedById,
    node.id
  );
  return {
    ...node,
    collapsed: hasOverride ? collapsedById[node.id] : node.collapsed,
    children: node.children
      ? node.children.map((child) => applyCollapsedState(child, collapsedById))
      : undefined,
  };
}

export default function GraphPage() {
  // ── Hydration-safe: start with defaults, load from localStorage in effect ──
  const [language, setLanguage] = useState<FeLanguage>(readStoredLanguage);
  const activeFeBundle = FE_BUNDLES[language];
  const [graphData, setGraphData] = useState<GraphData>(
    () => activeFeBundle.graphData
  );
  const [theme, setTheme] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);
  const [syncCode, setSyncCode] = useState<string | null>(null);
  const [syncReady, setSyncReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('off');
  const [localUpdatedAt, setLocalUpdatedAt] = useState(Date.now());
  const [questionAnswers, setQuestionAnswers] = useState<QuestionAnswerMap>({});

  useEffect(() => {
    // Load persisted data after mount to avoid SSR mismatch
    let collapsedById: Record<string, boolean> | null = null;

    try {
      const rawCollapsed = localStorage.getItem(COLLAPSED_STATE_KEY);
      if (rawCollapsed) {
        const parsed = JSON.parse(rawCollapsed) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          collapsedById = parsed as Record<string, boolean>;
        }
      }
    } catch {}

    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (isFeSikenGraphData(parsed)) {
          const parsedGraph = parsed as GraphData;
          const embeddedAnswers =
            parsedGraph.questionAnswers &&
            typeof parsedGraph.questionAnswers === 'object' &&
            !Array.isArray(parsedGraph.questionAnswers)
              ? parsedGraph.questionAnswers
              : null;

          if (embeddedAnswers) {
            setQuestionAnswers(embeddedAnswers);
          }

          const restored =
            collapsedById !== null
              ? {
                  ...parsedGraph,
                  root: applyCollapsedState(parsedGraph.root, collapsedById),
                }
              : parsedGraph;
          setGraphData(restored);
          if (localStorage.getItem(LANGUAGE_KEY) === null) {
            setLanguage(detectFeLanguage(restored));
          }
        } else {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(activeFeBundle.graphData)
          );
          if (collapsedById !== null) {
            setGraphData((prev) => ({
              ...prev,
              root: applyCollapsedState(prev.root, collapsedById),
            }));
          }
        }
      } else if (collapsedById !== null) {
        setGraphData((prev) => ({
          ...prev,
          root: applyCollapsedState(prev.root, collapsedById!),
        }));
      }
    } catch {}
    try {
      const storedLanguage = localStorage.getItem(
        LANGUAGE_KEY
      ) as FeLanguage | null;
      if (storedLanguage === 'ja' || storedLanguage === 'vi') {
        setLanguage(storedLanguage);
      }
    } catch {}
    try {
      const t = localStorage.getItem(THEME_KEY) as Theme | null;
      if (t === 'dark' || t === 'light') setTheme(t);
    } catch {}
    try {
      const storedSyncCode = localStorage.getItem(SYNC_CODE_KEY);
      if (storedSyncCode) setSyncCode(normalizeSyncCode(storedSyncCode));
    } catch {}
    try {
      const ts = Number(localStorage.getItem(LOCAL_UPDATED_AT_KEY));
      if (Number.isFinite(ts) && ts > 0) setLocalUpdatedAt(ts);
    } catch {}
    try {
      const rawAnswers = localStorage.getItem(QUESTION_ANSWERS_KEY);
      if (rawAnswers) {
        const parsed = JSON.parse(rawAnswers) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setQuestionAnswers(
            (prev) =>
              ({
                ...parsed,
                ...prev,
              } as QuestionAnswerMap)
          );
        }
      }
    } catch {}
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {}
  }, [language, mounted]);

  useEffect(() => {
    if (!mounted) return;
    setGraphData((prev) => {
      if (!isFeRootGraph(prev)) return prev;
      return applyLanguageToGraphData(prev, activeFeBundle.graphData, language);
    });
  }, [activeFeBundle.graphData, language, mounted]);

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }, [theme]);

  // Persist graph data
  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(graphData));
      const collapsedById: Record<string, boolean> = {};
      collectCollapsedState(graphData.root, collapsedById);
      localStorage.setItem(COLLAPSED_STATE_KEY, JSON.stringify(collapsedById));
      const now = Date.now();
      localStorage.setItem(LOCAL_UPDATED_AT_KEY, String(now));
      setLocalUpdatedAt(now);
    } catch {}
  }, [graphData, mounted]);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(
        QUESTION_ANSWERS_KEY,
        JSON.stringify(questionAnswers)
      );
    } catch {}
  }, [questionAnswers, mounted]);

  useEffect(() => {
    if (!mounted) return;
    setGraphData((prev) => ({
      ...prev,
      root: applyQuestionTypeMetrics(
        prev.root,
        questionAnswers,
        activeFeBundle.questionBank
      ),
      questionAnswers,
    }));
  }, [activeFeBundle.questionBank, mounted, questionAnswers]);

  // Reconcile local and cloud once when a sync code is present.
  useEffect(() => {
    if (!mounted || !syncCode) return;
    const code = syncCode;

    let cancelled = false;

    async function reconcile() {
      setSyncStatus('syncing');
      try {
        const remote = await pullSync(code);
        if (cancelled) return;

        const remoteUpdated = Date.parse(remote.updatedAt);
        if (remoteUpdated > localUpdatedAt) {
          setGraphData(remote.graphData);
          setQuestionAnswers(remote.graphData.questionAnswers ?? {});
          if (isFeRootGraph(remote.graphData)) {
            setLanguage(detectFeLanguage(remote.graphData));
          }
        } else {
          await pushSync(code, { ...graphData, questionAnswers });
          if (cancelled) return;
        }

        setSyncReady(true);
        setSyncStatus('synced');
      } catch {
        if (cancelled) return;
        setSyncReady(false);
        setSyncStatus('error');
      }
    }

    reconcile();

    return () => {
      cancelled = true;
    };
    // Only run once per code change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, syncCode]);

  // Auto-push local changes to cloud with debounce.
  useEffect(() => {
    if (!mounted || !syncCode || !syncReady) return;
    const code = syncCode;

    const timer = window.setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        await pushSync(code, { ...graphData, questionAnswers });
        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    }, 5000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [graphData, mounted, questionAnswers, syncCode, syncReady]);

  const handleEnableSync = useCallback(async () => {
    try {
      setSyncStatus('syncing');
      const created = await initSync({ ...graphData, questionAnswers });
      const code = normalizeSyncCode(created.syncCode);
      localStorage.setItem(SYNC_CODE_KEY, code);
      setSyncCode(code);
      setSyncReady(true);
      setSyncStatus('synced');
      alert(`Sync enabled. Your code: ${code}`);
    } catch (err) {
      setSyncStatus('error');
      alert(err instanceof Error ? err.message : 'Failed to enable sync.');
    }
  }, [graphData, questionAnswers]);

  const handleLinkSyncCode = useCallback(async () => {
    const input = prompt('Enter sync code');
    if (!input) return;

    const code = normalizeSyncCode(input);
    if (!code) {
      alert('Invalid sync code.');
      return;
    }

    try {
      setSyncStatus('syncing');
      const remote = await pullSync(code);
      localStorage.setItem(SYNC_CODE_KEY, code);
      setSyncCode(code);
      setGraphData(remote.graphData);
      setQuestionAnswers(remote.graphData.questionAnswers ?? {});
      if (isFeRootGraph(remote.graphData)) {
        setLanguage(detectFeLanguage(remote.graphData));
      }
      setSyncReady(true);
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      alert(err instanceof Error ? err.message : 'Failed to link sync code.');
    }
  }, []);

  const handleSyncNow = useCallback(async () => {
    if (!syncCode) return;
    try {
      setSyncStatus('syncing');
      await pushSync(syncCode, { ...graphData, questionAnswers });
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      alert(err instanceof Error ? err.message : 'Failed to sync now.');
    }
  }, [syncCode, graphData, questionAnswers]);

  const handleDisableSync = useCallback(() => {
    localStorage.removeItem(SYNC_CODE_KEY);
    setSyncCode(null);
    setSyncReady(false);
    setSyncStatus('off');
  }, []);

  // ── Drill-down state ────────────────────────────────────────────────────────
  // graphRootPath: array of Node IDs from true root to current drill-down root
  const [drillPath, setDrillPath] = useState<string[]>([]);

  const graphRootId =
    drillPath.length > 0 ? drillPath[drillPath.length - 1] : graphData.root.id;
  const graphRootNode = findNode(graphData.root, graphRootId) ?? graphData.root;

  // The nodes for the breadcrumb in header: TRUE ROOT + all drilled nodes
  const trueRoot = graphData.root;
  const graphRootPathNodes: Node[] = [
    trueRoot,
    ...(drillPath
      .filter((id) => id !== trueRoot.id)
      .map((id) => findNode(graphData.root, id))
      .filter(Boolean) as Node[]),
  ];

  const handleDrillDown = useCallback(
    (nodeId: string) => {
      if (nodeId === graphRootId) return; // already viewing this node as root
      const node = findNode(graphData.root, nodeId);
      if (!node?.children?.length) return;
      setDrillPath((prev) => [...prev, nodeId]);
      setSelectedId(null);
    },
    [graphData.root, graphRootId]
  );

  const handleBreadcrumbClick = useCallback(
    (nodeId: string) => {
      if (nodeId === graphData.root.id) {
        // Clicking the true root always resets to top
        setDrillPath([]);
      } else {
        const idx = drillPath.indexOf(nodeId);
        if (idx === -1) {
          setDrillPath([]);
        } else {
          setDrillPath((prev) => prev.slice(0, idx + 1));
        }
      }
      setSelectedId(null);
    },
    [drillPath, graphData.root.id]
  );

  // ── Selection & hover ───────────────────────────────────────────────────────
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // ── Context menu ────────────────────────────────────────────────────────────
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    nodeId: string;
  } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addParentId, setAddParentId] = useState<string | null>(null);
  const [resetViewSignal, setResetViewSignal] = useState(0);
  const [redrawSignal, setRedrawSignal] = useState(0);

  const handleUpdateNode = useCallback((id: string, updates: Partial<Node>) => {
    setGraphData((prev) => ({
      ...prev,
      root: updateNode(prev.root, id, updates),
    }));
  }, []);

  const handleDeleteNode = useCallback(
    (id: string) => {
      const node = findNode(graphData.root, id);
      if (!node) return;
      if (node.children?.length) {
        if (!confirm(`Delete "${node.name}" and all its children?`)) return;
      }
      setGraphData((prev) => ({ ...prev, root: deleteNode(prev.root, id) }));
      if (selectedId === id) setSelectedId(null);
      // If deleted node was in drill path, pop out
      if (drillPath.includes(id)) {
        setDrillPath((prev) => prev.slice(0, prev.indexOf(id)));
      }
    },
    [graphData.root, selectedId, drillPath]
  );

  const handleAddChild = useCallback((parentId: string, child: Node) => {
    setGraphData((prev) => ({
      ...prev,
      root: addChild(prev.root, parentId, child),
    }));
  }, []);

  const handleToggleCollapse = useCallback(
    (id: string) => {
      const node = findNode(graphData.root, id);
      if (!node) return;
      handleUpdateNode(id, { collapsed: !node.collapsed });
    },
    [graphData.root, handleUpdateNode]
  );

  const maxTreeDepth = getTreeDepth(graphData.root);
  const [visibleDepth, setVisibleDepth] = useState<number | null>(null);

  const handleCollapseLevel = useCallback(() => {
    const current = visibleDepth ?? maxTreeDepth;
    const next = Math.max(1, current - 1);
    setVisibleDepth(next);
    setGraphData((prev) => ({
      ...prev,
      root: setCollapsedByDepth(prev.root, next),
    }));
  }, [visibleDepth, maxTreeDepth]);

  const handleExpandLevel = useCallback(() => {
    const current = visibleDepth ?? maxTreeDepth;
    const next = Math.min(maxTreeDepth, current + 1);
    setVisibleDepth(next);
    setGraphData((prev) => ({
      ...prev,
      root: setCollapsedByDepth(prev.root, next),
    }));
  }, [visibleDepth, maxTreeDepth]);

  const handleExport = useCallback(() => {
    const blob = new Blob([JSON.stringify(graphData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${graphData.graphName}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [graphData]);

  const handleImport = useCallback((data: GraphData) => {
    setGraphData(data);
    setQuestionAnswers(data.questionAnswers ?? {});
    if (isFeRootGraph(data)) {
      setLanguage(detectFeLanguage(data));
    }
    setSelectedId(null);
    setDrillPath([]);
  }, []);

  const handleSetQuestionAnswer = useCallback(
    (questionId: string, answer: string) => {
      const nodeId = questionId.split('::q-')[0];
      setQuestionAnswers((prev) => {
        const nextAnswers = { ...prev, [questionId]: answer };
        setGraphData((prevGraph) => ({
          ...prevGraph,
          root: applyQuestionTypeMetrics(
            prevGraph.root,
            nextAnswers,
            activeFeBundle.questionBank,
            nodeId
          ),
          questionAnswers: nextAnswers,
        }));
        return nextAnswers;
      });
    },
    [activeFeBundle.questionBank]
  );

  const handleSetNodeConfidence = useCallback(
    (nodeId: string, value: number) => {
      const confidence = Math.max(0, Math.min(1, value));
      setGraphData((prev) => ({
        ...prev,
        root: updateNode(prev.root, nodeId, { confidence }),
        questionAnswers,
      }));
    },
    [questionAnswers]
  );

  const handleContextMenu = useCallback((e: MouseEvent, nodeId: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, nodeId });
  }, []);

  const handleOpenAddModal = useCallback(
    (parentId?: string) => {
      setAddParentId(parentId ?? graphRootId);
      setShowAddModal(true);
      setContextMenu(null);
    },
    [graphRootId]
  );

  const contextNode = contextMenu
    ? findNode(graphData.root, contextMenu.nodeId)
    : null;

  if (!mounted) {
    // Render a blank shell during SSR / before hydration
    return (
      <div
        className="flex flex-col h-screen"
        style={{ background: '#f0f2f7' }}
      />
    );
  }

  const dark = theme === 'dark';

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <Header
        graphData={graphData}
        graphRootPath={graphRootPathNodes}
        isDrilled={drillPath.length > 0}
        theme={theme}
        language={language}
        onThemeToggle={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onLanguageChange={setLanguage}
        onRenameGraph={(name) =>
          setGraphData((prev) => ({ ...prev, graphName: name }))
        }
        onResetView={() => setResetViewSignal((s) => s + 1)}
        onRedrawLayout={() => setRedrawSignal((s) => s + 1)}
        onCollapseLevel={handleCollapseLevel}
        onExpandLevel={handleExpandLevel}
        onExport={handleExport}
        onImport={handleImport}
        onAddNode={() => handleOpenAddModal(graphRootId)}
        onBreadcrumbClick={handleBreadcrumbClick}
        syncCode={syncCode}
        syncStatus={syncStatus}
        onEnableSync={handleEnableSync}
        onLinkSyncCode={handleLinkSyncCode}
        onSyncNow={handleSyncNow}
        onDisableSync={handleDisableSync}
      />

      <div
        className="flex flex-1 min-w-0 overflow-hidden"
        onClick={() => {
          if (contextMenu) setContextMenu(null);
        }}
      >
        <ForceGraph
          root={graphRootNode}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelectNode={(id) =>
            setSelectedId((prev) => (prev === id ? null : id))
          }
          onHoverNode={setHoveredId}
          onContextMenu={handleContextMenu}
          onDrillDown={handleDrillDown}
          resetViewSignal={resetViewSignal}
          redrawSignal={redrawSignal}
          dark={dark}
        />

        <Sidebar
          selectedId={selectedId}
          root={graphData.root}
          onUpdateNode={handleUpdateNode}
          onSelectNode={setSelectedId}
          questionBanks={{
            ja: FE_BUNDLES.ja.questionBank,
            vi: FE_BUNDLES.vi.questionBank,
          }}
          initialQuestionLanguage={language}
          questionAnswers={questionAnswers}
          onSetQuestionAnswer={handleSetQuestionAnswer}
          onSetNodeConfidence={handleSetNodeConfidence}
          dark={dark}
        />
      </div>

      {/* Context Menu */}
      {contextMenu && contextNode && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          nodeId={contextMenu.nodeId}
          isCollapsed={contextNode.collapsed}
          hasChildren={!!contextNode.children?.length}
          isRoot={contextMenu.nodeId === graphRootId}
          onClose={() => setContextMenu(null)}
          onAddChild={(id) => handleOpenAddModal(id)}
          onEdit={(id) => {
            setSelectedId(id);
            setContextMenu(null);
          }}
          onToggleCollapse={(id) => {
            handleToggleCollapse(id);
            setContextMenu(null);
          }}
          onDelete={(id) => {
            handleDeleteNode(id);
            setContextMenu(null);
          }}
        />
      )}

      <AddNodeModal
        open={showAddModal}
        root={graphData.root}
        defaultParentId={addParentId}
        onAdd={handleAddChild}
        onClose={() => setShowAddModal(false)}
      />
    </div>
  );
}
