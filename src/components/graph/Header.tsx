'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import Image from 'next/image';
import type { Node, GraphData, Theme, FeLanguage } from '@/types';
import { getAllNodes, getLeafNodes, computeScore } from '@/lib/graphUtils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  RotateCcw,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Download,
  Upload,
  Plus,
  Sun,
  Moon,
  Home,
  Menu,
  Cloud,
  Link2,
  Unlink,
  ChevronUp,
} from 'lucide-react';

type SyncStatus = 'off' | 'syncing' | 'synced' | 'error';

interface HeaderProps {
  graphData: GraphData;
  graphRootPath: Node[];
  isDrilled: boolean;
  theme: Theme;
  language: FeLanguage;
  onThemeToggle: () => void;
  onLanguageChange: (language: FeLanguage) => void;
  onRenameGraph: (name: string) => void;
  onResetView: () => void;
  onRedrawLayout: () => void;
  onCollapseLevel: () => void;
  onExpandLevel: () => void;
  onExport: () => void;
  onImport: (data: GraphData) => void;
  onAddNode: () => void;
  onBreadcrumbClick: (nodeId: string) => void;
  syncCode: string | null;
  syncStatus: SyncStatus;
  onEnableSync: () => void;
  onLinkSyncCode: () => void;
  onSyncNow: () => void;
  onDisableSync: () => void;
}

export default function Header({
  graphData,
  graphRootPath,
  isDrilled,
  theme,
  language,
  onThemeToggle,
  onLanguageChange,
  onRenameGraph,
  onResetView,
  onRedrawLayout,
  onCollapseLevel,
  onExpandLevel,
  onExport,
  onImport,
  onAddNode,
  onBreadcrumbClick,
  syncCode,
  syncStatus,
  onEnableSync,
  onLinkSyncCode,
  onSyncNow,
  onDisableSync,
}: HeaderProps) {
  const [editing, setEditing] = useState(false);
  const [nameValue, setNameValue] = useState(graphData.graphName);
  const [sheetOpen, setSheetOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const copyResetRef = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);
  const dark = theme === 'dark';

  useEffect(() => {
    setNameValue(graphData.graphName);
  }, [graphData.graphName]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commitName = () => {
    const t = nameValue.trim();
    if (t) onRenameGraph(t);
    setEditing(false);
  };

  const allNodes = useMemo(() => getAllNodes(graphData.root), [graphData.root]);
  const leafNodes = useMemo(
    () => getLeafNodes(graphData.root),
    [graphData.root]
  );
  const avgScore = useMemo(
    () => Math.round(computeScore(graphData.root) * 100),
    [graphData.root]
  );

  const scoreColor =
    avgScore === 0
      ? 'text-muted-foreground'
      : avgScore < 40
      ? 'text-destructive'
      : avgScore < 70
      ? 'text-yellow-500'
      : 'text-green-500';

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev: ProgressEvent<FileReader>) => {
      try {
        onImport(JSON.parse(ev.target?.result as string) as GraphData);
      } catch {
        alert('Invalid JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSheetAction = (action: () => void) => {
    action();
    setSheetOpen(false);
  };

  const copySyncCode = async () => {
    if (!syncCode) return;

    try {
      await navigator.clipboard.writeText(syncCode);
      setCopied(true);
    } catch {
      const result = prompt('Copy sync code:', syncCode);
      if (result === null) return;
      setCopied(true);
    }

    if (copyResetRef.current !== null) {
      window.clearTimeout(copyResetRef.current);
    }

    copyResetRef.current = window.setTimeout(() => {
      setCopied(false);
      copyResetRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (copyResetRef.current !== null) {
        window.clearTimeout(copyResetRef.current);
      }
    };
  }, []);

  const syncStatusLabel =
    syncStatus === 'syncing'
      ? 'Syncing'
      : syncStatus === 'synced'
      ? 'Synced'
      : syncStatus === 'error'
      ? 'Sync error'
      : 'Not synced';

  return (
    <TooltipProvider>
      <header className="flex items-center gap-2 px-3 sm:px-3.5 shrink-0 h-13 bg-background border-b">
        <Image
          src={dark ? '/logo-dark.png' : '/logo.png'}
          alt="Knowledge Graph logo"
          width={430}
          height={148}
          className="w-36 h-12 object-contain"
          priority
        />

        <div className="hidden sm:flex gap-3 ml-2 shrink-0">
          <StatBadge label="NODES" value={String(allNodes.length)} />
          <StatBadge label="TOPICS" value={String(leafNodes.length)} />
          <StatBadge
            label="PROGRESS"
            value={`${avgScore}%`}
            valueClassName={scoreColor}
          />
        </div>

        <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-none sm:shrink-0">
          {isDrilled && (
            <div className="flex items-center overflow-x-auto scrollbar-none max-w-35 sm:max-w-none">
              {graphRootPath.map((n, i) => (
                <span key={n.id} className="flex items-center shrink-0">
                  <ChevronRight className="h-3 w-3 mx-0.5 text-muted-foreground" />
                  <button
                    onClick={() => onBreadcrumbClick(n.id)}
                    className={cn(
                      'text-xs px-1.5 py-0.5 rounded transition-all max-w-20 sm:max-w-24 truncate font-mono',
                      i === graphRootPath.length - 1
                        ? 'text-violet-500 font-semibold bg-violet-500/10'
                        : 'text-muted-foreground hover:bg-muted'
                    )}
                    title={i === 0 ? 'Back to root' : n.name}
                  >
                    {i === 0 ? (
                      <Home className="h-3 w-3" />
                    ) : (
                      n.name
                        .replace(/^\d+-\d+_/, '')
                        .replace(/^\d+\.\d*_?/, '')
                        .replace(/^\d+_/, '') || n.name
                    )}
                  </button>
                </span>
              ))}
            </div>
          )}
          {editing ? (
            <Input
              ref={inputRef}
              value={nameValue}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setNameValue(e.target.value)
              }
              onBlur={commitName}
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter') commitName();
                if (e.key === 'Escape') {
                  setNameValue(graphData.graphName);
                  setEditing(false);
                }
              }}
            />
          ) : (
            <Button variant="ghost" onClick={() => setEditing(true)}>
              {graphData.graphName}
            </Button>
          )}
        </div>

        {/* Compact stats for mobile */}
        <div className="flex sm:hidden items-center gap-2 text-xs ml-1 shrink-0">
          <span className="text-muted-foreground">{allNodes.length}N</span>
          <span className={cn('font-semibold', scoreColor)}>{avgScore}%</span>
        </div>

        <div className="flex-1" />

        {/* Desktop Actions */}
        <div className="hidden md:flex gap-1.5 items-center">
          <LanguageToggle
            language={language}
            onLanguageChange={onLanguageChange}
          />

          <Separator orientation="vertical" className="h-5" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={onThemeToggle}
              >
                {dark ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{dark ? 'Light mode' : 'Dark mode'}</TooltipContent>
          </Tooltip>

          <Separator orientation="vertical" className="h-5" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onResetView}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reset view</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onRedrawLayout}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Redraw
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Redraw layout (clear manual positions)
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onCollapseLevel}
              >
                <ChevronDown className="h-3.5 w-3.5" />
                Collapse
              </Button>
            </TooltipTrigger>
            <TooltipContent>Collapse one level</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onExpandLevel}
              >
                <ChevronUp className="h-3.5 w-3.5" />
                Expand
              </Button>
            </TooltipTrigger>
            <TooltipContent>Expand one level</TooltipContent>
          </Tooltip>

          <Separator orientation="vertical" className="h-5" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onExport}
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </Button>
            </TooltipTrigger>
            <TooltipContent>Export as JSON</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Import
              </Button>
            </TooltipTrigger>
            <TooltipContent>Import from JSON</TooltipContent>
          </Tooltip>

          <Separator orientation="vertical" className="h-5" />

          {!syncCode ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onEnableSync}
              >
                <Cloud className="h-3.5 w-3.5" />
                Enable Sync
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onLinkSyncCode}
              >
                <Link2 className="h-3.5 w-3.5" />
                Link Code
              </Button>
            </>
          ) : (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={copySyncCode}
                    className="px-2 py-1 rounded-md bg-muted text-xs font-mono text-foreground/80 hover:bg-muted/80 transition-colors"
                  >
                    {syncCode} • {copied ? 'Copied' : syncStatusLabel}
                  </button>
                </TooltipTrigger>
                <TooltipContent>Click to copy sync code</TooltipContent>
              </Tooltip>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onSyncNow}
              >
                <Cloud className="h-3.5 w-3.5" />
                Sync Now
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5"
                onClick={onDisableSync}
              >
                <Unlink className="h-3.5 w-3.5" />
                Unlink
              </Button>
            </>
          )}

          <Button
            size="sm"
            className="h-8 gap-1.5 bg-linear-to-r from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 text-white border-0"
            onClick={onAddNode}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Node
          </Button>
        </div>

        {/* Mobile/Tablet Actions */}
        <div className="flex md:hidden items-center gap-1.5">
          {/* Add Node always visible */}
          <Button
            size="sm"
            className="h-8 w-8 p-0 bg-linear-to-r from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700 text-white border-0"
            onClick={onAddNode}
          >
            <Plus className="h-4 w-4" />
          </Button>

          {/* Hamburger sheet */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64 p-0">
              <SheetHeader className="px-4 py-3 border-b">
                <SheetTitle className="text-sm font-semibold text-left">
                  Menu
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Navigation and settings menu.
                </SheetDescription>
              </SheetHeader>

              <div className="flex flex-col p-3 gap-1">
                {/* Stats section */}
                <div className="flex justify-around p-3 mb-1 bg-muted/50 rounded-lg">
                  <StatBadge label="NODES" value={String(allNodes.length)} />
                  <StatBadge label="TOPICS" value={String(leafNodes.length)} />
                  <StatBadge
                    label="PROGRESS"
                    value={`${avgScore}%`}
                    valueClassName={scoreColor}
                  />
                </div>

                <SectionLabel>Appearance</SectionLabel>
                <div className="px-1 pb-2">
                  <LanguageToggle
                    language={language}
                    onLanguageChange={(nextLanguage) =>
                      handleSheetAction(() => onLanguageChange(nextLanguage))
                    }
                    fullWidth
                  />
                </div>
                <SheetButton
                  icon={
                    dark ? (
                      <Sun className="h-4 w-4" />
                    ) : (
                      <Moon className="h-4 w-4" />
                    )
                  }
                  label={dark ? 'Light mode' : 'Dark mode'}
                  onClick={() => handleSheetAction(onThemeToggle)}
                />

                <SectionLabel>View</SectionLabel>
                <SheetButton
                  icon={<RotateCcw className="h-4 w-4" />}
                  label="Reset view"
                  onClick={() => handleSheetAction(onResetView)}
                />
                <SheetButton
                  icon={<RefreshCw className="h-4 w-4" />}
                  label="Redraw layout"
                  onClick={() => handleSheetAction(onRedrawLayout)}
                />
                <SheetButton
                  icon={<ChevronDown className="h-4 w-4" />}
                  label="Collapse one level"
                  onClick={() => handleSheetAction(onCollapseLevel)}
                />
                <SheetButton
                  icon={<ChevronRight className="h-4 w-4" />}
                  label="Expand one level"
                  onClick={() => handleSheetAction(onExpandLevel)}
                />

                <SectionLabel>Data</SectionLabel>
                <SheetButton
                  icon={<Download className="h-4 w-4" />}
                  label="Export as JSON"
                  onClick={() => handleSheetAction(onExport)}
                />
                <SheetButton
                  icon={<Upload className="h-4 w-4" />}
                  label="Import from JSON"
                  onClick={() => {
                    setSheetOpen(false);
                    fileRef.current?.click();
                  }}
                />

                <SectionLabel>Sync</SectionLabel>
                {!syncCode ? (
                  <>
                    <SheetButton
                      icon={<Cloud className="h-4 w-4" />}
                      label="Enable cloud sync"
                      onClick={() => handleSheetAction(onEnableSync)}
                    />
                    <SheetButton
                      icon={<Link2 className="h-4 w-4" />}
                      label="Link sync code"
                      onClick={() => handleSheetAction(onLinkSyncCode)}
                    />
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={copySyncCode}
                      className="w-full text-left px-2 py-1 text-xs text-muted-foreground font-mono rounded hover:bg-muted/60 transition-colors"
                    >
                      {syncCode} • {copied ? 'Copied' : syncStatusLabel}
                    </button>
                    <SheetButton
                      icon={<Cloud className="h-4 w-4" />}
                      label="Sync now"
                      onClick={() => handleSheetAction(onSyncNow)}
                    />
                    <SheetButton
                      icon={<Unlink className="h-4 w-4" />}
                      label="Unlink code"
                      onClick={() => handleSheetAction(onDisableSync)}
                    />
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={handleImport}
        />
      </header>
    </TooltipProvider>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2 pt-2 pb-0.5">
      {children}
    </p>
  );
}

function SheetButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 w-full px-2 py-2 rounded-md text-sm text-foreground hover:bg-muted transition-colors text-left"
    >
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </button>
  );
}

function StatBadge({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0">
      <span className="text-[9px] tracking-widest text-muted-foreground font-medium uppercase">
        {label}
      </span>
      <span
        className={cn(
          'text-[13px] font-semibold text-foreground',
          valueClassName
        )}
      >
        {value}
      </span>
    </div>
  );
}

function LanguageToggle({
  language,
  onLanguageChange,
  fullWidth = false,
}: {
  language: FeLanguage;
  onLanguageChange: (language: FeLanguage) => void;
  fullWidth?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center rounded-md border border-line bg-muted/40 p-0.5',
        fullWidth && 'w-full'
      )}
    >
      {(['ja', 'vi'] as FeLanguage[]).map((item) => {
        const active = language === item;
        return (
          <button
            key={item}
            type="button"
            onClick={() => onLanguageChange(item)}
            className={cn(
              'min-w-10 rounded-sm px-2 py-1 text-[10px] font-semibold tracking-[0.2em] transition-colors',
              fullWidth && 'flex-1',
              active
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {item.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
