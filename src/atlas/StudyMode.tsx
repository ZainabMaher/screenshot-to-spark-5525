import { useEffect, useMemo, useState } from "react";
import {
  Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow,
} from "@xyflow/react";
import {
  BarChart3, CalendarCheck2, Check, ChevronLeft, ChevronRight, CircleHelp, Clock3,
  Flame, GraduationCap, ListChecks, Play, RotateCcw, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { edgeTypes, nodeTypes, TYPE_ICONS } from "./canvas-parts";
import type { ConceptNode, RelationEdge } from "./model";
import {
  getDueCards, presentationOrder, startOfToday,
  type ReviewEntry, type StudyCard, type StudyStats, type StudyStore,
} from "./study";

type PresentationModeProps = {
  mapTitle: string;
  nodes: ConceptNode[];
  edges: RelationEdge[];
  dark: boolean;
  onExit: () => void;
};

export function PresentationMode({ mapTitle, nodes, edges, dark, onExit }: PresentationModeProps) {
  const order = useMemo(() => presentationOrder(nodes, edges), [nodes, edges]);
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(0, order.length - 1));
  const activeId = order[safeIndex];
  const activeNode = nodes.find((node) => node.id === activeId);
  const previous = () => setIndex((value) => Math.max(0, value - 1));
  const next = () => setIndex((value) => Math.min(order.length - 1, value + 1));

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onExit();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        previous();
      } else if (event.key === "Home") {
        event.preventDefault();
        setIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        setIndex(order.length - 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onExit, order.length]);

  if (!activeNode || !activeId) return null;
  const progress = ((safeIndex + 1) / order.length) * 100;
  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="وضع العرض التقديمي" className="fixed inset-0 z-[80] flex h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center gap-3 border-b bg-card px-3 py-2 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-muted-foreground">{mapTitle}</p>
          <h2 className="truncate font-display text-base text-primary sm:text-lg">عرض تقديمي</h2>
        </div>
        <span className="shrink-0 text-sm font-medium" aria-live="polite">شريحة {safeIndex + 1} من {order.length}</span>
        <Button size="icon" variant="ghost" onClick={onExit} title="إنهاء العرض (Esc)" aria-label="إنهاء العرض"><X className="h-5 w-5" /></Button>
      </header>
      <div className="h-1.5 shrink-0 bg-muted" aria-hidden="true">
        <div className="h-full bg-highlight transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>
      <div className="min-h-0 flex-1" dir="ltr">
        <ReactFlowProvider>
          <PresentationCanvas nodes={nodes} edges={edges} order={order} activeId={activeId} dark={dark} />
        </ReactFlowProvider>
      </div>
      <footer className="border-t bg-card p-3 sm:p-4">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1 text-center sm:text-start">
            <h3 className="font-display text-xl text-primary sm:text-2xl">{activeNode.data.title || "بدون عنوان"}</h3>
            {activeNode.data.description && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{activeNode.data.description}</p>}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" onClick={previous} disabled={safeIndex === 0} className="gap-1.5"><ChevronRight className="h-4 w-4" /> السابق</Button>
            <Button onClick={next} disabled={safeIndex === order.length - 1} className="gap-1.5">التالي <ChevronLeft className="h-4 w-4" /></Button>
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">السهم الأيسر: التالي · السهم الأيمن: السابق · Esc: خروج</p>
      </footer>
    </div>
  );
}

function PresentationCanvas({ nodes, edges, order, activeId, dark }: {
  nodes: ConceptNode[];
  edges: RelationEdge[];
  order: string[];
  activeId: string;
  dark: boolean;
}) {
  const rf = useReactFlow<ConceptNode, RelationEdge>();
  const focusIds = useMemo(() => {
    const ids = new Set([activeId]);
    for (const edge of edges) {
      if (edge.source === activeId) ids.add(edge.target);
      if (edge.target === activeId) ids.add(edge.source);
    }
    return ids;
  }, [activeId, edges]);
  const displayNodes = useMemo(() => nodes.map((node) => ({
    ...node,
    selected: node.id === activeId,
    draggable: false,
    selectable: false,
    className: node.id === activeId ? "presentation-node-active" : focusIds.has(node.id) ? "presentation-node-context" : "presentation-node-dimmed",
  })), [nodes, activeId, focusIds]);
  const displayEdges = useMemo(() => edges.map((edge) => ({
    ...edge,
    selected: false,
    data: { ...edge.data!, studyOpacity: edge.source === activeId || edge.target === activeId ? 1 : 0.06 },
  })), [edges, activeId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void rf.fitView({ nodes: [...focusIds].map((id) => ({ id })), padding: 0.45, duration: 450, maxZoom: 1.35 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeId, focusIds, rf, order.length]);

  return (
    <ReactFlow<ConceptNode, RelationEdge>
      colorMode={dark ? "dark" : "light"}
      nodes={displayNodes}
      edges={displayEdges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      deleteKeyCode={null}
      zoomOnScroll={false}
      zoomOnDoubleClick={false}
      panOnDrag
      fitView
      minZoom={0.15}
      maxZoom={2}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--canvas-dot)" />
    </ReactFlow>
  );
}

type QuizDialogProps = {
  mapTitle: string;
  cards: StudyCard[];
  onAnswer: (nodeId: string, known: boolean) => void;
  onClose: () => void;
};

export function QuizDialog({ mapTitle, cards, onAnswer, onClose }: QuizDialogProps) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [knownTotal, setKnownTotal] = useState(0);
  const [finished, setFinished] = useState(false);
  const card = cards[index];

  const restart = () => {
    setIndex(0);
    setRevealed(false);
    setKnownTotal(0);
    setFinished(false);
  };
  const grade = (known: boolean) => {
    if (!card) return;
    onAnswer(card.nodeId, known);
    const nextKnown = knownTotal + (known ? 1 : 0);
    setKnownTotal(nextKnown);
    if (index === cards.length - 1) {
      setFinished(true);
    } else {
      setIndex((value) => value + 1);
      setRevealed(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent dir="rtl" className="max-h-[92dvh] w-[calc(100vw-1rem)] max-w-xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="pe-8 text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-primary"><GraduationCap className="h-5 w-5" /> اختبر نفسك</DialogTitle>
          <DialogDescription>{mapTitle} · أسئلة مولّدة من عقد الخريطة وعلاقاتها فقط</DialogDescription>
        </DialogHeader>
        {finished ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-foreground"><Check className="h-8 w-8" /></div>
            <h3 className="mt-4 font-display text-2xl text-primary">اكتملت الجولة</h3>
            <p className="mt-2 text-muted-foreground">نتيجتك</p>
            <p className="mt-1 text-4xl font-bold" aria-live="polite">{knownTotal} <span className="text-lg font-normal text-muted-foreground">من {cards.length}</span></p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">حُفظت مواعيد المراجعة القادمة. الإجابات الصحيحة تزيد الفاصل، وغير المعروفة تعود غدًا.</p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button onClick={restart} className="gap-2"><RotateCcw className="h-4 w-4" /> إعادة الاختبار</Button>
              <Button variant="outline" onClick={onClose}>العودة إلى الخريطة</Button>
            </div>
          </div>
        ) : card ? (
          <>
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>بطاقة {index + 1} من {cards.length}</span>
              <span>عرفت: {knownTotal}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full bg-highlight transition-[width]" style={{ width: `${((index + 1) / cards.length) * 100}%` }} /></div>
            <section className="rounded-xl border bg-card p-5 text-center shadow-soft sm:p-7">
              <CircleHelp className="mx-auto h-7 w-7 text-highlight" />
              <p className="mt-2 text-xs font-medium text-muted-foreground">{card.nodeTitle}</p>
              <h3 className="mt-4 text-lg font-semibold leading-relaxed sm:text-xl" aria-live="polite">{card.question}</h3>
              {revealed ? (
                <div className="mt-5 rounded-lg border bg-accent p-4" role="status">
                  <p className="text-xs text-muted-foreground">الإجابة</p>
                  <p className="mt-1 whitespace-pre-wrap font-semibold leading-relaxed text-accent-foreground">{card.answer}</p>
                </div>
              ) : (
                <p className="mt-5 text-sm text-muted-foreground">فكّر في الإجابة، ثم اكشفها لتقييم نفسك.</p>
              )}
            </section>
            {!revealed ? (
              <Button size="lg" className="w-full" onClick={() => setRevealed(true)}>أظهر الإجابة</Button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="lg" onClick={() => grade(false)}>لم أعرف</Button>
                <Button size="lg" onClick={() => grade(true)} className="gap-2"><Check className="h-4 w-4" /> عرفت</Button>
              </div>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type ReviewPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mapTitle: string;
  cards: StudyCard[];
  store: StudyStore;
  mapId: string;
  stats: StudyStats;
  onStart: () => void;
  onStats: () => void;
};

export function ReviewPanel({ open, onOpenChange, mapTitle, cards, store, mapId, stats, onStart, onStats }: ReviewPanelProps) {
  const dueCards = getDueCards(cards, store, mapId);
  const reviews = store.maps[mapId] ?? {};
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dir="rtl" side="right" className="flex w-[92vw] flex-col p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4 pe-12 text-start">
          <SheetTitle className="flex items-center gap-2 font-display text-primary"><CalendarCheck2 className="h-5 w-5" /> المراجعة اليوم</SheetTitle>
          <SheetDescription>{mapTitle} · {stats.dueToday} بطاقة مستحقة اليوم</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {dueCards.length ? (
            <ul className="space-y-2">
              {dueCards.map((card) => {
                const review = reviews[card.nodeId];
                const overdue = !!review && review.dueAt < startOfToday(Date.now());
                return (
                  <li key={card.id} className="rounded-lg border bg-card p-3">
                    <div className="flex items-start gap-2">
                      <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-highlight" />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium">{card.nodeTitle}</h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{card.question}</p>
                        <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><Clock3 className="h-3 w-3" /> {!review ? "بطاقة جديدة" : overdue ? "موعدها فات" : "مستحقة اليوم"}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <CalendarCheck2 className="mx-auto h-9 w-9 text-highlight" />
              <h3 className="mt-3 font-semibold">لا توجد بطاقات مستحقة</h3>
              <p className="mt-1 text-sm text-muted-foreground">أنجزت مراجعة اليوم. ستظهر البطاقات هنا عندما يحين موعدها.</p>
            </div>
          )}
        </div>
        <div className="space-y-2 border-t bg-card p-4">
          <Button className="w-full gap-2" disabled={!dueCards.length} onClick={onStart}><Play className="h-4 w-4" /> ابدأ مراجعة اليوم ({dueCards.length})</Button>
          <Button variant="outline" className="w-full gap-2" onClick={onStats}><BarChart3 className="h-4 w-4" /> عرض الإحصائيات</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function StudyStatsDialog({ open, onOpenChange, mapTitle, stats, cardCount }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mapTitle: string;
  stats: StudyStats;
  cardCount: number;
}) {
  const items = [
    { label: "مستحقة اليوم", value: stats.dueToday, icon: CalendarCheck2 },
    { label: "بطاقات تمت مراجعتها", value: stats.reviewed, icon: ListChecks },
    { label: "أيام المراجعة المتتالية", value: stats.streak, icon: Flame },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
        <DialogHeader className="pe-8 text-start">
          <DialogTitle className="flex items-center gap-2 font-display text-primary"><BarChart3 className="h-5 w-5" /> إحصائيات المراجعة</DialogTitle>
          <DialogDescription>ملخص تقدّمك في «{mapTitle}»، مع سلسلة المراجعة لكل خرائطك.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          {items.map(({ label, value, icon: Icon }) => (
            <section key={label} className="rounded-xl border bg-card p-4 text-center shadow-soft">
              <Icon className="mx-auto h-6 w-6 text-highlight" />
              <p className="mt-3 text-3xl font-bold">{value}</p>
              <h3 className="mt-1 text-xs text-muted-foreground">{label}</h3>
            </section>
          ))}
        </div>
        <div className="grid gap-3 rounded-xl border bg-muted/50 p-4 text-sm sm:grid-cols-2">
          <p><span className="text-muted-foreground">إجمالي بطاقات الخريطة: </span><b>{cardCount}</b></p>
          <p><span className="text-muted-foreground">إجمالي محاولات المراجعة: </span><b>{stats.totalReviews}</b></p>
          <p><span className="text-muted-foreground">إجابات «عرفت»: </span><b>{stats.knownReviews}</b></p>
          <p><span className="text-muted-foreground">نسبة الإتقان: </span><b>{stats.totalReviews ? Math.round((stats.knownReviews / stats.totalReviews) * 100) : 0}٪</b></p>
          <p><span className="text-muted-foreground">بطاقات لم تُراجع بعد: </span><b>{Math.max(0, cardCount - stats.reviewed)}</b></p>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">فواصل الإجابة الصحيحة: يوم، ثم 3 أيام، ثم أسبوع، ثم أسبوعان. «لم أعرف» تعيد البطاقة إلى الغد.</p>
        <DialogFooter className="sm:justify-start"><Button variant="outline" onClick={() => onOpenChange(false)}>إغلاق</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NodeStudyIcon({ node }: { node: ConceptNode }) {
  const Icon = TYPE_ICONS[node.data.type];
  return <Icon className="h-4 w-4" style={{ color: node.data.color }} />;
}
