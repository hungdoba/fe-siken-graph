'use client';

import { useState, useEffect } from 'react';
import type {
  Node,
  FeLanguage,
  QuestionAnswerMap,
  QuestionBank,
  QuestionItem,
} from '@/types';
import { computeScore, scoreColorHex, findNode } from '@/lib/graphUtils';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '../ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface SidebarProps {
  selectedId: string | null;
  root: Node;
  onUpdateNode: (id: string, updates: Partial<Node>) => void;
  onSelectNode: (id: string) => void;
  questionBanks: Record<FeLanguage, QuestionBank>;
  initialQuestionLanguage: FeLanguage;
  questionAnswers: QuestionAnswerMap;
  onSetQuestionAnswer: (questionId: string, answer: string) => void;
  onSetNodeConfidence: (nodeId: string, confidence: number) => void;
  dark: boolean;
}

export default function Sidebar({
  selectedId,
  root,
  onUpdateNode,
  onSelectNode,
  questionBanks,
  initialQuestionLanguage,
  questionAnswers,
  onSetQuestionAnswer,
  onSetNodeConfidence,
  dark,
}: SidebarProps) {
  const selected = selectedId ? findNode(root, selectedId) : null;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [questionLanguage, setQuestionLanguage] = useState<FeLanguage>(
    initialQuestionLanguage
  );

  useEffect(() => {
    setQuestionLanguage(initialQuestionLanguage);
  }, [initialQuestionLanguage]);

  useEffect(() => {
    setMobileOpen(false);
  }, [selectedId]);

  const score = selected ? computeScore(selected) : 0;
  const color = scoreColorHex(score, dark);
  const pct = Math.round(score * 100);
  const selectedQuestionsByLanguage = {
    ja: selected ? questionBanks.ja[selected.id] ?? [] : [],
    vi: selected ? questionBanks.vi[selected.id] ?? [] : [],
  } as const;

  const selectedQuestions =
    selectedQuestionsByLanguage[questionLanguage].length > 0
      ? selectedQuestionsByLanguage[questionLanguage]
      : selectedQuestionsByLanguage.ja;

  const showQuestionMode = !!selected && selectedQuestions.length > 0;

  return (
    <>
      <aside className="hidden md:flex flex-col shrink-0 overflow-hidden w-80 bg-surface border-l border-line shadow-lg">
        {selected ? (
          showQuestionMode ? (
            <QuestionPanel
              node={selected}
              questionsByLanguage={selectedQuestionsByLanguage}
              questionLanguage={questionLanguage}
              onQuestionLanguageChange={setQuestionLanguage}
              answers={questionAnswers}
              onSetAnswer={onSetQuestionAnswer}
              onSetConfidence={onSetNodeConfidence}
              onSetNote={(note) => onUpdateNode(selected.id, { note })}
            />
          ) : (
            <NodeDetail
              node={selected}
              onUpdate={(u) => onUpdateNode(selected.id, u)}
              onSelectNode={onSelectNode}
              dark={dark}
            />
          )
        ) : (
          <EmptyState />
        )}
      </aside>

      <div className="md:hidden">
        {mobileOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <div
          className="fixed bottom-0 left-0 right-0 z-40 rounded-t-2xl bg-surface border-t border-line shadow-2xl transition-transform duration-300 ease-in-out"
          style={{
            maxHeight: '78vh',
            transform: mobileOpen
              ? 'translateY(0)'
              : selected
              ? 'translateY(calc(100% - 56px))'
              : 'translateY(100%)',
          }}
        >
          <div
            className="flex items-center gap-3 px-4 cursor-pointer select-none"
            style={{ height: 56 }}
            onClick={() => setMobileOpen((o) => !o)}
          >
            <div className="flex-1 flex items-center gap-2.5 min-w-0">
              {selected ? (
                <>
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: color }}
                  />
                  <span className="text-sm font-semibold truncate text-ink">
                    {cleanNodeName(selected.name)}
                  </span>
                  <span
                    className="text-xs font-bold shrink-0"
                    style={{ color }}
                  >
                    {pct}%
                  </span>
                </>
              ) : (
                <span className="text-xs text-ink-3">No node selected</span>
              )}
            </div>
            <svg
              className="shrink-0 text-ink-3 transition-transform duration-300"
              style={{
                transform: mobileOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div
            className="overflow-y-auto border-t border-line"
            style={{ maxHeight: 'calc(78vh - 56px)' }}
          >
            {selected ? (
              showQuestionMode ? (
                <QuestionPanel
                  node={selected}
                  questionsByLanguage={selectedQuestionsByLanguage}
                  questionLanguage={questionLanguage}
                  onQuestionLanguageChange={setQuestionLanguage}
                  answers={questionAnswers}
                  onSetAnswer={onSetQuestionAnswer}
                  onSetConfidence={onSetNodeConfidence}
                  onSetNote={(note) => onUpdateNode(selected.id, { note })}
                />
              ) : (
                <NodeDetail
                  node={selected}
                  onUpdate={(u) => onUpdateNode(selected.id, u)}
                  onSelectNode={onSelectNode}
                  dark={dark}
                />
              )
            ) : (
              <EmptyState />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function QuestionPanel({
  node,
  questionsByLanguage,
  questionLanguage,
  onQuestionLanguageChange,
  answers,
  onSetAnswer,
  onSetConfidence,
  onSetNote,
}: {
  node: Node;
  questionsByLanguage: Record<FeLanguage, QuestionItem[]>;
  questionLanguage: FeLanguage;
  onQuestionLanguageChange: (language: FeLanguage) => void;
  answers: QuestionAnswerMap;
  onSetAnswer: (questionId: string, answer: string) => void;
  onSetConfidence: (nodeId: string, confidence: number) => void;
  onSetNote: (note: string) => void;
}) {
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [showAnswerSide, setShowAnswerSide] = useState(false);
  const [tipNote, setTipNote] = useState(node.note ?? '');

  const questions =
    questionsByLanguage[questionLanguage].length > 0
      ? questionsByLanguage[questionLanguage]
      : questionsByLanguage.ja;

  const activeQuestion = activeQuestionId
    ? questions.find((q) => q.id === activeQuestionId) ??
      questionsByLanguage.ja.find((q) => q.id === activeQuestionId) ??
      questionsByLanguage.vi.find((q) => q.id === activeQuestionId) ??
      null
    : null;

  useEffect(() => {
    setActiveQuestionId(null);
    setDialogOpen(false);
    setShowAnswerSide(false);
    setTipNote(node.note ?? '');
  }, [node.id]);

  const commitTipNote = () => {
    if (tipNote !== (node.note ?? '')) {
      onSetNote(tipNote);
    }
  };

  const answeredCount = questions.filter((q) => !!answers[q.id]).length;
  const correctCount = questions.filter((q) => {
    const picked = answers[q.id]?.trim();
    if (!picked || !q.answer) return false;
    return picked === q.answer.trim();
  }).length;
  const autoConfidence = answeredCount > 0 ? correctCount / answeredCount : 0;
  const confidence =
    typeof node.confidence === 'number' ? node.confidence : autoConfidence;
  const coverage = questions.length > 0 ? answeredCount / questions.length : 0;
  const confidencePct = Math.round(confidence * 100);
  const coveragePct = Math.round(coverage * 100);
  const selectedAnswer = activeQuestionId
    ? answers[activeQuestionId]
    : undefined;
  const isCorrect =
    !!activeQuestion &&
    !!selectedAnswer &&
    !!activeQuestion.answer &&
    selectedAnswer.trim() === activeQuestion.answer.trim();

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 shrink-0 border-b border-line bg-surface-2">
        <div className="text-[9px] tracking-widest text-ink-3 mb-1">
          QUESTION SET
        </div>
        <div className="text-sm font-semibold text-ink truncate">
          {node.name}
        </div>
        <div className="text-[11px] text-ink-2 mt-1 mb-2">
          {answeredCount} / {questions.length} answered
        </div>
        <QuestionLanguageToggle
          language={questionLanguage}
          onLanguageChange={onQuestionLanguageChange}
        />
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-ink-3 tracking-widest">
            <span>CONFIDENCE</span>
            <span>{confidencePct}%</span>
          </div>
          <div className="px-0.5">
            <Slider
              min={0}
              max={100}
              step={1}
              trackColor="#A3E2AD"
              value={[confidencePct]}
              onValueChange={([v]) => onSetConfidence(node.id, v / 100)}
            />
          </div>
          <div className="text-[10px] text-ink-3">Coverage: {coveragePct}%</div>
          <div className="pt-1">
            <div className="text-[10px] text-ink-3 tracking-widest mb-1">
              TIPS NOTE
            </div>
            <Textarea
              value={tipNote}
              onChange={(e) => setTipNote(e.target.value)}
              onBlur={commitTipNote}
              placeholder="Write tips to solve this question type..."
              rows={3}
              className="w-full rounded-md px-2.5 py-1.5 text-xs outline-none resize-y leading-relaxed bg-surface border border-line focus:border-accent transition-colors text-ink font-mono"
            />
          </div>
        </div>
      </div>

      <div className="p-3.5 flex flex-col gap-2 overflow-auto flex-1">
        {questions.map((question, idx) => {
          const picked = answers[question.id];
          return (
            <button
              key={question.id}
              onClick={() => {
                setActiveQuestionId(question.id);
                setShowAnswerSide(false);
                setDialogOpen(true);
              }}
              className="w-full text-left rounded-md border border-line bg-surface-2 hover:bg-app px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-ink-3 shrink-0">
                  Q{idx + 1}
                </span>
                <span className="text-[11px] text-ink-2 truncate">
                  {question.title}
                </span>
              </div>
              {picked && (
                <div className="text-[10px] mt-1 text-ink-3">
                  Selected: {picked}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setShowAnswerSide(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-hidden p-0 bg-surface border border-line text-ink">
          {activeQuestion && (
            <>
              <DialogHeader className="px-5 py-4 border-b border-line bg-surface-2">
                <DialogTitle className="text-base text-ink font-semibold">
                  {activeQuestion.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-ink-3">
                  {activeQuestion.source ?? `Question ${activeQuestion.id}`}
                </DialogDescription>
                <div className="pt-2">
                  <QuestionLanguageToggle
                    language={questionLanguage}
                    onLanguageChange={onQuestionLanguageChange}
                  />
                </div>
              </DialogHeader>

              {!showAnswerSide ? (
                <div className="p-4 sm:p-5 overflow-y-auto max-h-[calc(88vh-148px)] flex flex-col gap-4">
                  {activeQuestion.questionText && (
                    <p className="text-sm leading-relaxed text-ink-2 whitespace-pre-wrap">
                      {activeQuestion.questionText}
                    </p>
                  )}

                  {activeQuestion.questionImages.map((src) => (
                    <img
                      key={src}
                      src={src}
                      alt="Question"
                      className="w-full rounded border border-line bg-surface"
                      loading="lazy"
                    />
                  ))}
                  <div className="grid grid-cols-2 gap-2">
                    {activeQuestion.choices.map((choice) => {
                      const active = selectedAnswer === choice.label;
                      return (
                        <button
                          key={`${activeQuestion.id}-${choice.label}`}
                          onClick={() =>
                            onSetAnswer(activeQuestion.id, choice.label)
                          }
                          className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
                            active
                              ? 'border-[#A3E2AD] bg-[#A3E2AD]/30 shadow-[0_0_0_1px_rgba(163,226,173,0.3),0_8px_24px_-12px_rgba(163,226,173,0.7)]'
                              : 'border-line bg-surface-2 hover:bg-app'
                          }`}
                        >
                          <div className="text-xs font-semibold text-ink">
                            {choice.label}
                            {choice.text ? `: ${choice.text}` : ''}
                          </div>
                          {choice.img && (
                            <img
                              src={normalizeImagePath(choice.img)}
                              alt={`Choice ${choice.label}`}
                              className="mt-2 w-full rounded border border-line bg-surface"
                              loading="lazy"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 sm:p-5 overflow-y-auto max-h-[calc(88vh-148px)] flex flex-col gap-3">
                  <div className="rounded-md border border-line bg-surface-2 p-3">
                    <div className="text-[10px] tracking-widest text-ink-3 mb-1">
                      RESULT
                    </div>
                    <div className="text-sm text-ink-2 mb-2">
                      {selectedAnswer
                        ? isCorrect
                          ? 'Correct'
                          : 'Incorrect'
                        : 'Select an answer first'}
                    </div>
                    {activeQuestion.answer && (
                      <div className="text-sm text-ink-2 mb-2">
                        Correct answer: {activeQuestion.answer}
                      </div>
                    )}
                    {activeQuestion.explanation && (
                      <p className="text-sm leading-relaxed text-ink-2 whitespace-pre-wrap">
                        {activeQuestion.explanation}
                      </p>
                    )}
                    {activeQuestion.explanationImages.map((src) => (
                      <img
                        key={src}
                        src={src}
                        alt="Explanation"
                        className="mt-2 w-full rounded border border-line bg-surface"
                        loading="lazy"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="px-5 py-3 border-t border-line bg-surface-2 flex items-center justify-between">
                <div className="text-xs text-ink-3">
                  {showAnswerSide ? 'Answer side' : 'Question side'}
                </div>
                <button
                  onClick={() => setShowAnswerSide((v) => !v)}
                  className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink hover:bg-app transition-colors"
                >
                  {showAnswerSide
                    ? 'Back to question'
                    : 'Flip card (show answer)'}
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NodeDetail({
  node,
  onUpdate,
  onSelectNode,
  dark,
}: {
  node: Node;
  onUpdate: (u: Partial<Node>) => void;
  onSelectNode: (id: string) => void;
  dark: boolean;
}) {
  const [name, setName] = useState(node.name);
  const [current, setCurrent] = useState(node.current);
  const [total, setTotal] = useState(node.total);
  const [totalInput, setTotalInput] = useState(String(node.total));
  const [note, setNote] = useState(node.note ?? '');

  useEffect(() => {
    setName(node.name);
    setCurrent(node.current);
    setTotal(node.total);
    setTotalInput(String(node.total));
    setNote(node.note ?? '');
  }, [node.id, node.name, node.current, node.total, node.note]);

  const score = computeScore(node);
  const color = scoreColorHex(score, dark);
  const pct = Math.round(score * 100);
  const hasChildren = !!node.children?.length;

  const commitName = () => {
    const t = name.trim();
    if (t && t !== node.name) onUpdate({ name: t });
  };

  const handleCurrentChange = (val: number) => {
    const c = Math.max(0, Math.min(val, total));
    setCurrent(c);
    onUpdate({ current: c });
  };

  const commitTotal = () => {
    const t = Math.max(1, parseInt(totalInput) || 1);
    setTotal(t);
    setTotalInput(String(t));
    const newCurrent = Math.min(current, t);
    setCurrent(newCurrent);
    onUpdate({ total: t, current: newCurrent });
  };

  const commitNote = () => {
    if (note !== (node.note ?? '')) onUpdate({ note });
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 shrink-0 border-b border-line bg-surface-2">
        <div className="flex items-center gap-2.5 mb-2">
          <ScoreRing score={score} color={color} size={44} />
          <div className="flex-1 min-w-0">
            <div className="text-[9px] tracking-widest mb-0.5 text-ink-3">
              {node.id}
            </div>
            <div
              className="text-xl font-bold leading-none font-display"
              style={{ color }}
            >
              {pct}%
            </div>
          </div>
        </div>
        <div className="h-0.5 rounded-full overflow-hidden bg-line">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, background: color }}
          />
        </div>
      </div>

      <div className="p-3.5 flex flex-col gap-3.5 overflow-auto flex-1">
        <Field label="NAME">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
            }}
            className="w-full rounded-md px-2.5 py-1.5 text-xs outline-none transition-colors bg-surface-2 border border-line focus:border-accent text-ink"
          />
        </Field>

        {!hasChildren && (
          <>
            <Field label="TOTAL">
              <input
                type="number"
                min={1}
                value={totalInput}
                onChange={(e) => setTotalInput(e.target.value)}
                onBlur={commitTotal}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTotal();
                }}
                className="w-full rounded-md px-2.5 py-1.5 text-xs outline-none transition-colors bg-surface-2 border border-line text-ink"
              />
            </Field>

            <Field label={`CURRENT  ·  ${current} / ${total}`}>
              <div className="pt-2 pb-1 px-0.5">
                <Slider
                  min={0}
                  max={total}
                  step={1}
                  value={[current]}
                  onValueChange={([v]) => handleCurrentChange(v)}
                  trackColor={color}
                />
                <div className="flex justify-between mt-1.5">
                  <span className="text-[9px] text-ink-3">0</span>
                  <span className="text-[9px] text-ink-3">{total}</span>
                </div>
              </div>
            </Field>
          </>
        )}

        {hasChildren && (
          <div className="rounded-md px-3 py-2 text-[11px] bg-surface-2 border border-line text-ink-2">
            Score averaged from {node.children!.length} children
          </div>
        )}

        <Field label="NOTE">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={commitNote}
            placeholder="Add notes here…"
            rows={4}
            className="w-full min-h-72 rounded-md px-2.5 py-1.5 text-xs outline-none resize-y leading-relaxed bg-surface-2 border border-line focus:border-accent transition-colors text-ink font-mono"
          />
        </Field>

        {hasChildren && node.children && (
          <div>
            <div className="text-[9px] tracking-widest mb-2 text-ink-3">
              CHILDREN ({node.children.length})
            </div>
            <div className="flex flex-col gap-1">
              {node.children.map((child) => {
                const cScore = computeScore(child);
                const cColor = scoreColorHex(cScore, dark);
                const cPct = Math.round(cScore * 100);
                const hasGrandchildren = !!child.children?.length;
                return (
                  <button
                    key={child.id}
                    onClick={() => onSelectNode(child.id)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left w-full transition-all cursor-pointer bg-surface-2 border border-line hover:bg-app hover:border-line-2"
                  >
                    <div
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: cColor }}
                    />
                    <span className="flex-1 text-[11px] truncate text-ink-2 font-mono">
                      {cleanNodeName(child.name) || child.name}
                    </span>
                    <span
                      className="text-[11px] font-semibold shrink-0"
                      style={{ color: cColor }}
                    >
                      {cPct}%
                    </span>
                    {hasGrandchildren && (
                      <span className="text-[10px] shrink-0 text-ink-3">⬡</span>
                    )}
                    <span className="text-[10px] shrink-0 text-ink-3">›</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionLanguageToggle({
  language,
  onLanguageChange,
}: {
  language: FeLanguage;
  onLanguageChange: (language: FeLanguage) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
      {(['ja', 'vi'] as FeLanguage[]).map((item) => {
        const active = item === language;
        return (
          <button
            key={item}
            type="button"
            onClick={() => onLanguageChange(item)}
            className={`rounded-sm px-2.5 py-1 text-[10px] font-semibold tracking-[0.2em] transition-colors ${
              active
                ? 'bg-accent text-white'
                : 'text-ink-3 hover:text-ink hover:bg-surface-2'
            }`}
          >
            {item.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}

function ScoreRing({
  score,
  color,
  size,
}: {
  score: number;
  color: string;
  size: number;
}) {
  const r = (size - 6) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const angle = score * Math.PI * 2;
  const x = cx + r * Math.sin(angle);
  const y = cy - r * Math.cos(angle);
  const arcPath =
    score === 0
      ? ''
      : score >= 1
      ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.001} ${cy - r}`
      : `M ${cx} ${cy - r} A ${r} ${r} 0 ${
          angle > Math.PI ? 1 : 0
        } 1 ${x} ${y}`;
  return (
    <svg width={size} height={size} className="shrink-0">
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth={3}
      />
      {arcPath && (
        <path
          d={arcPath}
          fill="none"
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function EmptyState() {
  return (
    <div className="p-5 flex flex-col gap-5">
      <div className="text-[9px] tracking-widest text-ink-3">
        NO NODE SELECTED
      </div>
      <p className="text-[11px] leading-relaxed text-ink-2">
        Click any node to inspect and edit its progress.
      </p>

      <div>
        <div className="text-[9px] tracking-widest mb-2.5 text-ink-3">
          COLOR SCALE
        </div>
        <div className="flex flex-col gap-1.5">
          {[
            { label: 'Not started', range: '0%', v: 'var(--color-none)' },
            { label: 'Beginner', range: '1–39%', v: 'var(--color-low)' },
            { label: 'Developing', range: '40–69%', v: 'var(--color-mid)' },
            { label: 'Proficient', range: '70–89%', v: 'var(--color-good)' },
            { label: 'Mastered', range: '90–100%', v: 'var(--color-full)' },
          ].map(({ label, range, v }) => (
            <div key={label} className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-sm shrink-0 border border-line"
                style={{ background: v }}
              />
              <span className="text-[11px] flex-1 text-ink-2">{label}</span>
              <span className="text-[10px] text-ink-3">{range}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="text-[9px] tracking-widest mb-2.5 text-ink-3">TIPS</div>
        {[
          'Click to select a node',
          'Double-click to drill into children',
          'Right-click for context menu',
          'Hover to highlight full subtree',
          'Drag nodes to reposition',
          'Scroll to zoom · drag to pan',
        ].map((tip) => (
          <div key={tip} className="flex gap-1.5 text-[11px] leading-7">
            <span className="text-ink-3">›</span>
            <span className="text-ink-2">{tip}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[9px] tracking-widest text-ink-3">{label}</label>
      {children}
    </div>
  );
}

function cleanNodeName(name: string): string {
  return name
    .replace(/^(\d+-)+\d+_/, '')
    .replace(/^\d+\.\d*_?/, '')
    .replace(/^\d+_/, '');
}

function normalizeImagePath(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}
