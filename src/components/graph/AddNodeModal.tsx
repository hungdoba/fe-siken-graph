'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import type { Node } from '@/types';
import { getAllNodes, generateId } from '@/lib/graphUtils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface AddNodeModalProps {
  open: boolean;
  root: Node;
  defaultParentId?: string | null;
  onAdd: (parentId: string, node: Node) => void;
  onClose: () => void;
}

export default function AddNodeModal({
  open,
  root,
  defaultParentId,
  onAdd,
  onClose,
}: AddNodeModalProps) {
  const allNodes = useMemo(() => getAllNodes(root), [root]);
  const [parentId, setParentId] = useState(defaultParentId || root.id);
  const [name, setName] = useState('');
  const [total, setTotal] = useState(5);
  const nameRef = useRef<HTMLInputElement>(null);

  // Sync parentId when defaultParentId changes (e.g. opened from different nodes)
  useEffect(() => {
    setParentId(defaultParentId || root.id);
  }, [defaultParentId, root.id]);

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setName('');
      setTotal(5);
      setTimeout(() => nameRef.current?.focus(), 0);
    }
  }, [open]);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(parentId, {
      id: generateId(),
      name: trimmed,
      current: 0,
      total: Math.max(1, total),
      collapsed: false,
    });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-90 p-6 gap-0">
        <DialogHeader className="mb-5">
          <DialogTitle className="text-base font-bold">
            Add New Node
          </DialogTitle>
          <DialogDescription className="sr-only">
            Fill in the details to add a new node to the graph.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3.5">
          <ModalField label="NAME">
            <Input
              ref={nameRef}
              value={name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setName(e.target.value)
              }
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter') handleSubmit();
              }}
              placeholder="Node name…"
              className="h-8 text-xs"
            />
          </ModalField>

          <ModalField label="PARENT">
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allNodes.map((n) => (
                  <SelectItem key={n.id} value={n.id} className="text-xs">
                    {n.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ModalField>

          <ModalField label="MAX SCORE">
            <Input
              type="number"
              min={1}
              value={total}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setTotal(parseInt(e.target.value) || 5)
              }
              className="h-8 text-xs"
            />
          </ModalField>
        </div>

        <div className="flex gap-2 mt-6 justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!name.trim()}
            onClick={handleSubmit}
            className={cn(
              'text-white border-0',
              name.trim()
                ? 'bg-linear-to-br from-violet-500 to-indigo-600 hover:from-violet-600 hover:to-indigo-700'
                : 'bg-muted text-muted-foreground cursor-not-allowed'
            )}
          >
            Add Node
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModalField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-[9px] text-muted-foreground tracking-widest uppercase">
        {label}
      </Label>
      {children}
    </div>
  );
}
