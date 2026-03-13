"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Plus, Pencil, ChevronRight, ChevronDown, Trash2 } from "lucide-react";

interface ContextMenuProps {
  x: number;
  y: number;
  nodeId: string;
  isCollapsed: boolean;
  hasChildren: boolean;
  isRoot: boolean;
  onClose: () => void;
  onAddChild: (nodeId: string) => void;
  onEdit: (nodeId: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
}

export default function ContextMenu({
  x,
  y,
  nodeId,
  isCollapsed,
  hasChildren,
  isRoot,
  onClose,
  onAddChild,
  onEdit,
  onToggleCollapse,
  onDelete,
}: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mousedown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Element)) onClose();
    };
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const close = () => onClose();

    document.addEventListener("mousedown", mousedown);
    document.addEventListener("keydown", keydown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("contextmenu", close);
    return () => {
      document.removeEventListener("mousedown", mousedown);
      document.removeEventListener("keydown", keydown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("contextmenu", close);
    };
  }, [onClose]);

  const menuW = 190;
  const menuH = 170;
  const adjX = x + menuW > window.innerWidth ? x - menuW : x;
  const adjY = y + menuH > window.innerHeight ? y - menuH : y;

  const items = [
    {
      label: isCollapsed ? "Expand" : "Collapse",
      icon: isCollapsed ? (
        <ChevronRight className="h-3.5 w-3.5" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" />
      ),
      action: () => {
        onToggleCollapse(nodeId);
        onClose();
      },
      danger: false,
      disabled: !hasChildren,
    },
    {
      label: "Add Child",
      icon: <Plus className="h-3.5 w-3.5" />,
      action: () => {
        onAddChild(nodeId);
        onClose();
      },
      danger: false,
      disabled: false,
    },
    {
      label: "Edit",
      icon: <Pencil className="h-3.5 w-3.5" />,
      action: () => {
        onEdit(nodeId);
        onClose();
      },
      danger: false,
      disabled: false,
    },
    {
      label: "Delete",
      icon: <Trash2 className="h-3.5 w-3.5" />,
      action: () => {
        onDelete(nodeId);
        onClose();
      },
      danger: true,
      disabled: isRoot,
    },
  ];

  return (
    <div
      ref={ref}
      className="fixed z-50 bg-popover border border-border rounded-lg p-1 shadow-lg"
      style={{ left: adjX, top: adjY, minWidth: menuW }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map(({ label, icon, action, danger, disabled }) => (
        <button
          key={label}
          onClick={disabled ? undefined : action}
          disabled={disabled}
          className={cn(
            "flex items-center gap-2.5 w-full py-1.5 px-2.5 rounded-md text-xs text-left transition-colors",
            disabled
              ? "text-muted-foreground cursor-not-allowed"
              : danger
                ? "text-destructive cursor-pointer hover:bg-destructive/10"
                : "text-muted-foreground cursor-pointer hover:bg-accent hover:text-accent-foreground",
          )}
        >
          <span className="w-3.5 flex items-center justify-center">{icon}</span>
          {label}
        </button>
      ))}
    </div>
  );
}
