import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, MiniMap,
  ConnectionMode, useEdgesState, useNodesState, useReactFlow, getNodesBounds, getViewportForBounds,
  type Connection, type OnSelectionChangeParams,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import {
  Plus, Search, Undo2, Redo2, Download, Upload, Image as ImageIcon, Map as MapIcon, ChevronDown,
  Trash2, Copy, X, Check, Loader2, AlertCircle, FilePlus2, LayoutTemplate, Sparkles, Maximize, Network, Moon, Sun, Wand2, Keyboard,
  BookOpenCheck, RotateCcw, Eye, EyeOff, Play, GraduationCap, CalendarCheck2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  NODE_TYPES, NODE_COLORS, EDGE_COLORS, RELATION_PRESETS, STORAGE_KEY, TYPE_COLORS,
  blankMap, cleanEdges, cleanNodes, demoMap, loadStore, makeEdge, makeNode, moveMapToTrash,
  purgeMapFromTrash, restoreMapFromTrash, sanitizeMap, serializeStore, typeLabel, uid, withMarker,
  type AtlasMap, type AtlasStore, type ConceptData, type ConceptNode, type ConceptType, type RelationEdge, type RelationData,
} from "./model";
import { edgeTypes, nodeTypes, TYPE_ICONS } from "./canvas-parts";
import { arrangeMap, duplicatePosition } from "./layout";
import { MAP_TEMPLATES, mapFromTemplate, type MapTemplate } from "./templates";
import { keyboardAction, readTheme, saveTheme, readHintSeen, saveHintSeen, hasSavedStore } from "./preferences";
import { PresentationMode, QuizDialog, ReviewPanel, StudyStatsDialog } from "./StudyMode";
import {
  buildStudyCards, getDueCards, getStudyStats, loadStudyStore, recordReview, saveStudyStore,
  type StudyCard,
} from "./study";

type Snapshot = { nodes: ConceptNode[]; edges: RelationEdge[] };
type SaveStatus = "idle" | "saved" | "saving" | "error";

export default function AtlasApp() {
  const [store, setStore] = useState<AtlasStore | null>(null);
  useEffect(() => setStore(loadStore()), []);
  if (!store) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="ms-2 h-5 w-5 animate-spin" /> جارٍ التحميل…
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <Workspace initial={store} />
    </ReactFlowProvider>
  );
}

function Workspace({ initial }: { initial: AtlasStore }) {
  const rf = useReactFlow<ConceptNode, RelationEdge>();
  const [maps, setMaps] = useState<AtlasMap[]>(initial.maps);
  const [trash, setTrash] = useState<AtlasMap[]>(initial.trash);
  const [currentId, setCurrentId] = useState(initial.currentId);
  const current = maps.find((m) => m.id === currentId) ?? maps[0]!;
  const [nodes, setNodes, onNodesChange] = useNodesState<ConceptNode>(current.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<RelationEdge>(current.edges);
  const [status, setStatus] = useState<SaveStatus>(() => (hasSavedStore() ? "saved" : "idle"));
  const [dark, setDark] = useState(readTheme);
  useEffect(() => saveTheme(dark), [dark]);
  const [hintOpen, setHintOpen] = useState(() => !readHintSeen());
  const dismissHint = () => { saveHintSeen(); setHintOpen(false); };
  const [selection, setSelection] = useState<{ node?: string; edge?: string }>({});
  const [addOpen, setAddOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [miniMapVisible, setMiniMapVisible] = useState(true);
  const [miniMapCollapsed, setMiniMapCollapsed] = useState(false);
  const [study, setStudy] = useState(loadStudyStore);
  const lastStudySaved = useRef(study);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [quizSession, setQuizSession] = useState<{ key: number; cards: StudyCard[] } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  useEffect(() => {
    if (lastStudySaved.current === study) return;
    if (saveStudyStore(study)) lastStudySaved.current = study;
    else toast.error("تعذّر حفظ تقدّم المراجعة في هذا المتصفح");
  }, [study]);
  const [purgeTarget, setPurgeTarget] = useState<AtlasMap | null>(null);
  const [titleDraft, setTitleDraft] = useState(current.title);
  const fileRef = useRef<HTMLInputElement>(null);

  // ---------- Undo / redo ----------
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const [, bump] = useState(0);
  const live = useRef<Snapshot>({ nodes, edges });
  live.current = { nodes, edges };
  const snap = (): Snapshot => ({ nodes: cleanNodes(live.current.nodes) as ConceptNode[], edges: cleanEdges(live.current.edges).map((e) => withMarker(e as RelationEdge)) });
  const record = useCallback(() => {
    past.current.push(snap());
    if (past.current.length > 100) past.current.shift();
    future.current = [];
    bump((x) => x + 1);
  }, []);
  const restore = (s: Snapshot) => {
    setNodes(s.nodes);
    setEdges(s.edges);
    setSelection({});
  };
  const undo = useCallback(() => {
    const s = past.current.pop();
    if (!s) return;
    future.current.push(snap());
    restore(s);
    bump((x) => x + 1);
  }, []);
  const redo = useCallback(() => {
    const s = future.current.pop();
    if (!s) return;
    past.current.push(snap());
    restore(s);
    bump((x) => x + 1);
  }, []);
  const resetHistory = () => {
    past.current = [];
    future.current = [];
    bump((x) => x + 1);
  };

  // ---------- Persistence (debounced, only when content changed) ----------
  const buildStore = useCallback(
    (): AtlasStore => ({
      version: 3,
      currentId,
      maps: maps.map((m) => (m.id === currentId ? { ...m, nodes, edges } : m)),
      trash,
    }),
    [maps, currentId, nodes, edges, trash],
  );
  const lastSaved = useRef<string>(serializeStore(initial));
  useEffect(() => {
    const data = serializeStore(buildStore());
    if (data === lastSaved.current) return;
    setStatus("saving");
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, data);
        lastSaved.current = data;
        setStatus("saved");
      } catch {
        setStatus("error");
        toast.error("تعذّر الحفظ — قد تكون مساحة التخزين ممتلئة");
      }
    }, 600);
    return () => clearTimeout(t);
  }, [buildStore]);

  // Keep list counters, thumbnails and modification dates in sync with the live canvas.
  useEffect(() => {
    setMaps((ms) => {
      let changed = false;
      const next = ms.map((m) => {
        if (m.id !== currentId) return m;
        const unchanged = JSON.stringify(cleanNodes(m.nodes)) === JSON.stringify(cleanNodes(nodes))
          && JSON.stringify(cleanEdges(m.edges)) === JSON.stringify(cleanEdges(edges));
        if (unchanged) return m;
        changed = true;
        return { ...m, nodes, edges, updatedAt: Date.now() };
      });
      return changed ? next : ms;
    });
  }, [nodes, edges, currentId]);

  // ---------- Map management ----------
  const openMap = (target: AtlasMap, nextMaps: AtlasMap[]) => {
    const committed = nextMaps.map((m) => {
      if (m.id !== currentId) return m;
      const unchanged = JSON.stringify(cleanNodes(m.nodes)) === JSON.stringify(cleanNodes(nodes))
        && JSON.stringify(cleanEdges(m.edges)) === JSON.stringify(cleanEdges(edges));
      return unchanged ? m : { ...m, nodes, edges, updatedAt: Date.now() };
    });
    setMaps(committed.some((m) => m.id === target.id) ? committed : [...committed, target]);
    setCurrentId(target.id);
    setNodes(target.nodes);
    setEdges(target.edges);
    setTitleDraft(target.title);
    setSelection({});
    resetHistory();
    setTimeout(() => rf.fitView({ padding: 0.25, duration: 300 }), 50);
  };
  const switchTo = (id: string) => {
    if (id === currentId) return;
    const t = maps.find((m) => m.id === id);
    if (t) openMap(t, maps);
  };
  const newMap = (demo = false) => {
    const m = demo ? demoMap() : blankMap(`خريطة ${maps.length + 1}`);
    openMap(m, maps);
    toast.success(demo ? "تم إنشاء خريطة المثال" : "تم إنشاء خريطة جديدة");
  };
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const templatePreviews = useMemo(() => (templatesOpen ? MAP_TEMPLATES.map((t) => ({ t, map: mapFromTemplate(t) })) : []), [templatesOpen]);
  const applyTemplate = (t: MapTemplate) => {
    openMap(mapFromTemplate(t), maps);
    setTemplatesOpen(false);
    toast.success(`تم إنشاء «${t.title}»`);
  };
  const renameMap = () => {
    const t = titleDraft.trim() || "خريطة بدون عنوان";
    setTitleDraft(t);
    setMaps((ms) => ms.map((m) => (m.id === currentId ? { ...m, title: t, updatedAt: Date.now() } : m)));
  };
  const deleteMap = () => {
    const result = moveMapToTrash(buildStore(), { ...current, nodes, edges });
    const next = result.maps.find((m) => m.id === result.currentId)!;
    setMaps(result.maps);
    setTrash(result.trash);
    setCurrentId(next.id);
    setNodes(next.nodes);
    setEdges(next.edges);
    setTitleDraft(next.title);
    setSelection({});
    resetHistory();
    toast.success("نُقلت الخريطة إلى سلة المحذوفات");
  };
  const restoreMap = (id: string) => {
    const result = restoreMapFromTrash(buildStore(), id);
    if (!result) return;
    setTrash(result.store.trash);
    openMap(result.map, result.store.maps);
    setTrashOpen(false);
    toast.success("تمت استعادة الخريطة");
  };
  const permanentlyDeleteMap = (id: string) => {
    setTrash(purgeMapFromTrash(buildStore(), id).trash);
    setPurgeTarget(null);
    toast.success("تم الحذف النهائي للخريطة");
  };

  // ---------- Node / edge ops ----------
  const centerPos = () => {
    const el = document.querySelector(".react-flow");
    const r = el?.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: r ? r.left + r.width / 2 : 400, y: r ? r.top + r.height / 2 : 300 });
    const pos = { x: p.x - 120, y: p.y - 40 };
    // step down/right until the spot is clear of existing cards (w≈240, h≈110)
    for (let i = 0; i < 40; i++) {
      const hit = rf.getNodes().some((n) => Math.abs(n.position.x - pos.x) < 260 && Math.abs(n.position.y - pos.y) < 130);
      if (!hit) break;
      pos.y += 140;
      if (i % 4 === 3) { pos.x -= 280; pos.y -= 560; }
    }
    return pos;
  };
  const addNode = (d: Partial<ConceptData>) => {
    record();
    const n = { ...makeNode(d, centerPos()), selected: true };
    setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })), n]);
    setEdges((es) => es.map((e) => ({ ...e, selected: false })));
    setSelection({ node: n.id });
  };
  const editSession = useRef<string | null>(null);
  const updateNode = (id: string, patch: Partial<ConceptData>) => {
    if (editSession.current !== id) {
      record();
      editSession.current = id;
    }
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch, updatedAt: Date.now() } } : n)));
  };
  const updateEdge = (id: string, patch: Partial<RelationData>) => {
    if (editSession.current !== id) {
      record();
      editSession.current = id;
    }
    setEdges((es) => es.map((e) => (e.id === id ? withMarker({ ...e, data: { ...e.data!, ...patch } }) : e)));
  };
  const deleteNode = (id: string) => {
    record();
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
    setSelection({});
  };
  const duplicateNode = (id: string) => {
    const src = nodes.find((n) => n.id === id);
    if (!src) return;
    record();
    const n = { ...makeNode({ ...src.data, title: `${src.data.title} (نسخة)`, createdAt: Date.now() }, duplicatePosition(src, nodes)), selected: true };
    setNodes((ns) => [...ns.map((x) => ({ ...x, selected: false })), n]);
    setSelection({ node: n.id });
  };
  const deleteEdge = (id: string) => {
    record();
    setEdges((es) => es.filter((e) => e.id !== id));
    setSelection({});
  };

  const isValidConnection = useCallback(
    (c: Connection | RelationEdge) =>
      c.source !== c.target && !live.current.edges.some((e) => e.source === c.source && e.target === c.target),
    [],
  );
  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || !isValidConnection(c)) return;
      record();
      const e = { ...makeEdge(c.source, c.target, undefined, undefined, { sourceHandle: c.sourceHandle, targetHandle: c.targetHandle }), selected: true };
      setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
      setEdges((es) => [...es.map((x) => ({ ...x, selected: false })), e]);
      setSelection({ edge: e.id });
      toast("تم إنشاء العلاقة — يمكنك تسميتها من اللوحة الجانبية");
    },
    [isValidConnection, record],
  );

  const onSelectionChange = useCallback(({ nodes: ns, edges: es }: OnSelectionChangeParams) => {
    const n0 = ns[0];
    const e0 = es[0];
    if (ns.length === 1 && es.length === 0 && n0) setSelection({ node: n0.id });
    else if (es.length === 1 && ns.length === 0 && e0) setSelection({ edge: e0.id });
    else setSelection({});
    editSession.current = null;
  }, []);

  // ---------- Search ----------
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return nodes.filter((n) => `${n.data.title} ${n.data.description}`.toLowerCase().includes(q)).slice(0, 20);
  }, [query, nodes]);
  const focusNode = (n: ConceptNode) => {
    setNodes((ns) => ns.map((x) => ({ ...x, selected: x.id === n.id })));
    setEdges((es) => es.map((e) => ({ ...e, selected: false })));
    setSelection({ node: n.id });
    rf.setCenter(n.position.x + 120, n.position.y + 50, { zoom: 1.2, duration: 400 });
    setSearchOpen(false);
  };

  // ---------- Export / import ----------
  const download = (href: string, name: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    a.click();
  };
  const safeName = current.title.replace(/[\\/:*?"<>|]+/g, "-").trim() || "map";
  const exportJson = () => {
    const data = { app: "concept-atlas", version: 1, id: current.id, title: current.title, createdAt: current.createdAt, updatedAt: Date.now(), nodes: cleanNodes(nodes), edges: cleanEdges(edges) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    download(url, `${safeName}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("تم تصدير الخريطة");
  };
  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const m = sanitizeMap(parsed);
      if (!m) throw new Error("bad");
      const fresh: AtlasMap = { ...m, id: uid(), title: maps.some((x) => x.title === m.title) ? `${m.title} (مستوردة)` : m.title };
      openMap(fresh, maps);
      toast.success(`تم استيراد «${fresh.title}» — ${fresh.nodes.length} عقدة و${fresh.edges.length} علاقة`);
    } catch {
      toast.error("الملف غير صالح. اختر ملف JSON صدّرته من أطلس المفاهيم.");
    }
  };
  const exportImage = async () => {
    if (!nodes.length) {
      toast.error("الخريطة فارغة");
      return;
    }
    const vp = document.querySelector<HTMLElement>(".react-flow__viewport");
    if (!vp) {
      toast.error("تعذّر تصدير الصورة");
      return;
    }
    const bounds = getNodesBounds(nodes);
    const w = Math.min(4000, Math.max(800, bounds.width + 300));
    const h = Math.min(4000, Math.max(600, bounds.height + 300));
    const t = getViewportForBounds(bounds, w, h, 0.2, 2, 0.1);
    try {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--canvas") || "white";
      const url = await toPng(vp, { backgroundColor: bg, width: w, height: h, style: { width: `${w}px`, height: `${h}px`, transform: `translate(${t.x}px, ${t.y}px) scale(${t.zoom})` } });
      download(url, `${safeName}.png`);
      toast.success("تم حفظ الصورة");
    } catch {
      toast.error("تعذّر تصدير الصورة");
    }
  };

  const autoArrange = () => {
    if (!nodes.length) return;
    record();
    const r = arrangeMap(nodes, edges);
    setNodes(r.nodes);
    setEdges(r.edges);
    setTimeout(() => rf.fitView({ padding: 0.25, duration: 300 }), 50);
  };

  // keyboard shortcuts
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const editing = !!el.closest?.("input, textarea, select, [contenteditable=true]");
      if (presentationOpen || quizSession) return;
      const action = keyboardAction(e, editing);
      if (action === "close") {
        setSearchOpen(false);
        closePanelRef.current();
        return;
      }
      if (action === "search") { e.preventDefault(); setSearchOpen(true); return; }
      if (editing || document.querySelector("[role=dialog]")) return;
      if (action === "add") { e.preventDefault(); setAddOpen(true); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [undo, redo, presentationOpen, quizSession]);

  const selNode = selection.node ? nodes.find((n) => n.id === selection.node) : undefined;
  const selEdge = selection.edge ? edges.find((e) => e.id === selection.edge) : undefined;
  const nodeTitle = (id: string) => nodes.find((n) => n.id === id)?.data.title || "—";
  const closePanel = () => {
    setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    setSelection({});
  };
  const closePanelRef = useRef(closePanel);
  closePanelRef.current = closePanel;

  // ---------- Study mode: presentation, self-testing and spaced review ----------
  const studyCards = useMemo(() => buildStudyCards(nodes, edges), [nodes, edges]);
  const studyStats = getStudyStats(studyCards, study, current.id);
  const startQuiz = (cards: StudyCard[]) => {
    if (!cards.length) return;
    closePanel();
    setQuizSession({ key: Date.now(), cards });
  };
  const answerCard = (nodeId: string, known: boolean) => {
    setStudy((value) => recordReview(value, current.id, nodeId, known));
    // Review history is keyed by map id; an unsaved example map would get a new id on reload.
    if (!hasSavedStore()) {
      try {
        const data = serializeStore(buildStore());
        localStorage.setItem(STORAGE_KEY, data);
        lastSaved.current = data;
        setStatus("saved");
      } catch { /* the regular autosave reports storage errors */ }
    }
  };

  return (
    <div dir="rtl" className="flex h-dvh flex-col bg-background">
      {/* Toolbar */}
      <header className="z-10 flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2 pe-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground"><Network className="h-4 w-4" /></div>
          <span className="hidden font-display text-lg text-primary md:inline">أطلس المفاهيم</span>
        </div>

        <DropdownMenu dir="rtl">
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5" aria-label="الخرائط"><MapIcon className="h-4 w-4" /> <span className="hidden sm:inline">الخرائط ({maps.length})</span><ChevronDown className="h-3.5 w-3.5" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-96 max-w-[calc(100vw-2rem)] p-2">
            <DropdownMenuLabel>خرائطك</DropdownMenuLabel>
            <div className="max-h-[60vh] overflow-y-auto">
              {maps.map((m) => (
                <DropdownMenuItem key={m.id} onSelect={() => switchTo(m.id)} className="flex items-center gap-3 p-2">
                  <MapThumbnail map={m.id === currentId ? { ...m, nodes, edges } : m} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{m.title}</span>
                      {m.id === currentId && <Check className="h-4 w-4 shrink-0 text-highlight" />}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {m.id === currentId ? nodes.length : m.nodes.length} عقدة · {m.id === currentId ? edges.length : m.edges.length} علاقة
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">آخر تعديل: {formatMapDate(m.updatedAt)}</span>
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => newMap(true)}><Sparkles className="h-4 w-4" /> خريطة مثال</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive"><Trash2 className="h-4 w-4" /> نقل الخريطة الحالية إلى السلة</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Input
          aria-label="عنوان الخريطة"
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={renameMap}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          className="h-8 w-40 border-transparent bg-transparent font-semibold shadow-none hover:border-input focus-visible:border-input sm:w-56"
        />

        <Button size="sm" variant="ghost" onClick={() => newMap(false)} title="خريطة جديدة" className="gap-1.5"><FilePlus2 className="h-4 w-4" /><span className="hidden lg:inline">خريطة جديدة</span></Button>
        <Button size="sm" variant="ghost" onClick={() => setTemplatesOpen(true)} title="قوالب جاهزة" className="gap-1.5"><LayoutTemplate className="h-4 w-4" /><span className="hidden lg:inline">قوالب جاهزة</span></Button>

        <div className="ms-auto flex flex-wrap items-center gap-1">
          <Button size="sm" onClick={() => setAddOpen(true)} title="إضافة عقدة (N)" className="gap-1.5"><Plus className="h-4 w-4" /> إضافة عقدة</Button>

          <Popover open={searchOpen} onOpenChange={setSearchOpen}>
            <PopoverTrigger asChild>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="بحث (Ctrl+K)" aria-label="بحث"><Search className="h-4 w-4" /></Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-2" dir="rtl">
              <Input autoFocus placeholder="ابحث في العناوين والأوصاف…" value={query} onChange={(e) => setQuery(e.target.value)} />
              <div className="mt-2 max-h-72 overflow-auto">
                {query.trim() && !results.length && <p className="p-3 text-center text-sm text-muted-foreground">لا توجد نتائج</p>}
                {results.map((n) => {
                  const Icon = TYPE_ICONS[n.data.type];
                  return (
                    <button key={n.id} onClick={() => focusNode(n)} className="flex w-full items-start gap-2 rounded-md p-2 text-start hover:bg-muted">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: n.data.color }} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{n.data.title}</span>
                        {n.data.description && <span className="block truncate text-xs text-muted-foreground">{n.data.description}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>

          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={undo} disabled={!past.current.length} title="تراجع (Ctrl+Z)" aria-label="تراجع"><Undo2 className="h-4 w-4 -scale-x-100" /></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={redo} disabled={!future.current.length} title="إعادة (Ctrl+Y)" aria-label="إعادة"><Redo2 className="h-4 w-4 -scale-x-100" /></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => rf.fitView({ padding: 0.25, duration: 300 })} title="ملاءمة العرض" aria-label="ملاءمة العرض"><Maximize className="h-4 w-4" /></Button>
          <Button
            size="icon"
            variant="ghost"
            className="hidden h-8 w-8 md:inline-flex"
            onClick={() => setMiniMapVisible((visible) => !visible)}
            title={miniMapVisible ? "إخفاء الخريطة المصغّرة" : "إظهار الخريطة المصغّرة"}
            aria-label={miniMapVisible ? "إخفاء الخريطة المصغّرة" : "إظهار الخريطة المصغّرة"}
            aria-pressed={miniMapVisible}
          >
            {miniMapVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </Button>
          <Button size="sm" variant="ghost" className="gap-1.5" onClick={autoArrange} disabled={!nodes.length} title="ترتيب تلقائي"><Wand2 className="h-4 w-4" /><span className="hidden lg:inline">ترتيب تلقائي</span></Button>
          <Button size="sm" variant="ghost" className="h-10 min-w-10 gap-1.5 px-2 sm:h-8 sm:min-w-0" onClick={() => { closePanel(); setPresentationOpen(true); }} disabled={!nodes.length} title="عرض تقديمي" aria-label="عرض تقديمي"><Play className="h-4 w-4" /><span className="hidden xl:inline">عرض تقديمي</span></Button>
          <Button size="sm" variant="ghost" className="h-10 min-w-10 gap-1.5 px-2 sm:h-8 sm:min-w-0" onClick={() => startQuiz(studyCards)} disabled={!studyCards.length} title="اختبر نفسك" aria-label="اختبر نفسك"><GraduationCap className="h-4 w-4" /><span className="hidden xl:inline">اختبر نفسك</span></Button>
          <Button size="sm" variant="ghost" className="h-10 min-w-10 gap-1 px-2 sm:h-8 sm:min-w-0" onClick={() => setReviewOpen(true)} title="المراجعة اليوم" aria-label={`المراجعة اليوم (${studyStats.dueToday})`}><CalendarCheck2 className="h-4 w-4" /><span className="text-xs">{studyStats.dueToday}</span></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setLegendOpen(true)} title="دليل أنواع العقد" aria-label="دليل أنواع العقد"><BookOpenCheck className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" className="h-8 gap-1 px-2" onClick={() => setTrashOpen(true)} title="سلة المحذوفات" aria-label={`سلة المحذوفات (${trash.length})`}><Trash2 className="h-4 w-4" /><span className="text-xs">{trash.length}</span></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDark((d) => !d)} title={dark ? "الوضع النهاري" : "الوضع الليلي"} aria-label={dark ? "الوضع النهاري" : "الوضع الليلي"}>{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>

          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5"><Download className="h-4 w-4" /><span className="hidden sm:inline">تصدير / استيراد</span></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={exportJson}><Download className="h-4 w-4" /> تصدير JSON</DropdownMenuItem>
              <DropdownMenuItem onSelect={exportImage}><ImageIcon className="h-4 w-4" /> تصدير صورة PNG</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> استيراد JSON</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ""; }} />

          <SaveBadge status={status} />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <main className="relative min-w-0 flex-1" dir="ltr">
          <ReactFlow<ConceptNode, RelationEdge>
            colorMode={dark ? "dark" : "light"}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onSelectionChange={onSelectionChange}
            onNodeDragStart={() => record()}
            onBeforeDelete={async () => { record(); return true; }}
            onPaneClick={() => setSelection({})}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={["Delete", "Backspace"]}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            minZoom={0.15}
            maxZoom={2.5}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="var(--canvas-dot)" />
            <Controls position="bottom-left" showInteractive={false} />
          </ReactFlow>
          {miniMapVisible && (
            <section aria-label="لوحة الخريطة المصغّرة" dir="rtl" className="absolute bottom-4 right-4 z-10 hidden w-56 overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lift md:block">
              <div className="flex h-8 items-center justify-between border-b px-2.5">
                <h2 className="text-xs font-medium">الخريطة المصغّرة</h2>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6"
                  onClick={() => setMiniMapCollapsed((collapsed) => !collapsed)}
                  title={miniMapCollapsed ? "توسيع الخريطة المصغّرة" : "طيّ الخريطة المصغّرة"}
                  aria-label={miniMapCollapsed ? "توسيع الخريطة المصغّرة" : "طيّ الخريطة المصغّرة"}
                  aria-expanded={!miniMapCollapsed}
                >
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${miniMapCollapsed ? "rotate-180" : ""}`} />
                </Button>
              </div>
              {!miniMapCollapsed && (
                <MiniMap
                  pannable
                  zoomable
                  className="atlas-minimap"
                  nodeColor={(n) => (n.data as ConceptData).color}
                  nodeStrokeColor="var(--foreground)"
                  nodeStrokeWidth={1.2}
                  maskColor="var(--minimap-mask)"
                />
              )}
            </section>
          )}

          {!nodes.length && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6" dir="rtl">
              <div className="pointer-events-auto max-w-md rounded-xl border bg-card p-8 text-center shadow-soft">
                <Network className="mx-auto mb-3 h-10 w-10 text-highlight" />
                <h2 className="font-display text-xl text-primary">ابدأ برسم أفكارك</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  أضف عقدة لأي فكرة أو مفهوم أو سؤال، ثم اسحب من النقطة الصغيرة على حافة العقدة إلى عقدة أخرى لإنشاء علاقة مسمّاة بينهما.
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <Button onClick={() => setAddOpen(true)} className="gap-1.5"><Plus className="h-4 w-4" /> إضافة عقدة</Button>
                  <Button variant="outline" onClick={() => newMap(true)} className="gap-1.5"><Sparkles className="h-4 w-4" /> افتح مثالًا</Button>
                </div>
              </div>
            </div>
          )}
          {hintOpen && (
            <div dir="rtl" role="note" aria-label="تلميح البداية" className={`absolute bottom-4 right-4 z-20 w-80 max-w-[calc(100%-2rem)] rounded-xl border bg-card p-4 text-sm shadow-lift ${miniMapVisible ? "md:right-64" : ""}`}>
              <h3 className="mb-2 font-display text-base text-primary">مرحبًا في أطلس المفاهيم</h3>
              <ul className="space-y-1.5 leading-relaxed text-muted-foreground">
                <li>• <b className="text-foreground">أضف عقدة</b> من زر «إضافة عقدة» أو بالضغط على N.</li>
                <li>• <b className="text-foreground">اربط عقدتين</b> بالسحب من النقطة الصغيرة على حافة عقدة إلى أخرى.</li>
                <li>• <b className="text-foreground">صدّر خريطتك</b> من قائمة «تصدير / استيراد» كملف JSON أو صورة PNG.</li>
              </ul>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Keyboard className="h-3.5 w-3.5" /> N إضافة · Ctrl+K بحث · Esc إغلاق</p>
              <Button size="sm" className="mt-3 w-full" onClick={dismissHint}>فهمت</Button>
            </div>
          )}
        </main>

        {(selNode || selEdge) && (
          <aside className="absolute inset-x-0 bottom-0 z-20 max-h-[65%] overflow-auto border-t bg-card shadow-lift md:static md:max-h-none md:w-80 md:border-s md:border-t-0 md:shadow-none">
            {selNode && (
              <NodeEditor key={selNode.id} node={selNode} onChange={(p) => updateNode(selNode.id, p)} onDelete={() => deleteNode(selNode.id)} onDuplicate={() => duplicateNode(selNode.id)} onClose={closePanel} />
            )}
            {selEdge && (
              <EdgeEditor key={selEdge.id} edge={selEdge} from={nodeTitle(selEdge.source)} to={nodeTitle(selEdge.target)} onChange={(p) => updateEdge(selEdge.id, p)} onDelete={() => deleteEdge(selEdge.id)} onClose={closePanel} />
            )}
          </aside>
        )}
      </div>

      <AddNodeDialog open={addOpen} onOpenChange={setAddOpen} onCreate={addNode} />

      {presentationOpen && (
        <PresentationMode mapTitle={current.title} nodes={nodes} edges={edges} dark={dark} onExit={() => setPresentationOpen(false)} />
      )}
      {quizSession && (
        <QuizDialog key={quizSession.key} mapTitle={current.title} cards={quizSession.cards} onAnswer={answerCard} onClose={() => setQuizSession(null)} />
      )}
      <ReviewPanel
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        mapTitle={current.title}
        cards={studyCards}
        store={study}
        mapId={current.id}
        stats={studyStats}
        onStart={() => {
          setReviewOpen(false);
          startQuiz(getDueCards(studyCards, study, current.id));
        }}
        onStats={() => { setReviewOpen(false); setStatsOpen(true); }}
      />
      <StudyStatsDialog open={statsOpen} onOpenChange={setStatsOpen} mapTitle={current.title} stats={studyStats} cardCount={studyCards.length} />

      <Dialog open={templatesOpen} onOpenChange={setTemplatesOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader className="text-start">
            <DialogTitle>قوالب جاهزة</DialogTitle>
            <DialogDescription>اختر قالبًا لإنشاء خريطة جديدة مرتبة يمكنك تعديلها بحرية.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {templatePreviews.map(({ t, map }) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t)}
                aria-label={`استخدام قالب ${t.title}`}
                className="flex min-h-11 flex-col gap-2 rounded-lg border bg-card p-3 text-start transition-colors hover:border-highlight focus-visible:outline-2 focus-visible:outline-ring"
              >
                <MapThumbnail map={map} />
                <span className="font-semibold">{t.title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{t.description}</span>
                <span className="text-xs font-medium text-highlight">{map.nodes.length} عقدة · {map.edges.length} علاقة</span>
              </button>
            ))}
          </div>
          <DialogFooter className="sm:justify-start">
            <Button variant="outline" className="min-h-11" onClick={() => setTemplatesOpen(false)}>إغلاق</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={legendOpen} onOpenChange={setLegendOpen}>
        <DialogContent dir="rtl" className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader className="text-start">
            <DialogTitle>دليل أنواع العقد</DialogTitle>
            <DialogDescription>معنى كل نوع ولونه الافتراضي وأيقونته. يمكنك تخصيص لون أي عقدة من لوحة التعديل.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-2">
            {NODE_TYPES.map((type) => {
              const Icon = TYPE_ICONS[type.value];
              return (
                <div key={type.value} className="rounded-lg border bg-card p-3">
                  <div className="flex items-center gap-2 font-semibold" style={{ color: TYPE_COLORS[type.value] }}>
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border" style={{ backgroundColor: `${TYPE_COLORS[type.value]}12`, borderColor: `${TYPE_COLORS[type.value]}55` }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    {type.label}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{TYPE_GUIDANCE[type.value]}</p>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={trashOpen} onOpenChange={setTrashOpen}>
        <DialogContent dir="rtl" className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader className="text-start">
            <DialogTitle>سلة المحذوفات</DialogTitle>
            <DialogDescription>الخرائط هنا محفوظة في متصفحك ويمكنك استعادتها أو حذفها نهائيًا.</DialogDescription>
          </DialogHeader>
          {!trash.length ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">سلة المحذوفات فارغة</div>
          ) : (
            <div className="space-y-2">
              {trash.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                  <MapThumbnail map={m} />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium">{m.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{m.nodes.length} عقدة · {m.edges.length} علاقة</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">آخر تعديل: {formatMapDate(m.updatedAt)}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => restoreMap(m.id)}><RotateCcw className="h-4 w-4" /> استعادة</Button>
                    <Button size="sm" variant="outline" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setPurgeTarget(m)}><Trash2 className="h-4 w-4" /> حذف نهائي</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>نقل «{current.title}» إلى سلة المحذوفات؟</AlertDialogTitle>
            <AlertDialogDescription>ستنتقل الخريطة بكل عقدها وعلاقاتها إلى السلة، ويمكنك استعادتها لاحقًا.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction onClick={deleteMap} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">نقل إلى السلة</AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!purgeTarget} onOpenChange={(open) => { if (!open) setPurgeTarget(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف «{purgeTarget?.title}» نهائيًا؟</AlertDialogTitle>
            <AlertDialogDescription>سيُحذف كل محتوى الخريطة نهائيًا من متصفحك. لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:justify-start">
            <AlertDialogAction onClick={() => purgeTarget && permanentlyDeleteMap(purgeTarget.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">حذف نهائي</AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const TYPE_GUIDANCE: Record<ConceptType, string> = {
  concept: "مفهوم أو مبدأ عام؛ استخدمه لتعريف الأساس الذي ترتبط به أفكار أخرى.",
  question: "سؤال يحتاج إلى بحث أو جواب؛ استخدمه لتحديد ما تريد استكشافه.",
  person: "شخص أو مفكّر؛ استخدمه لنسبة الأفكار والأقوال والمساهمات لصاحبها.",
  project: "مشروع أو عمل له خطوات؛ استخدمه لجمع المفاهيم والموارد المرتبطة بتنفيذه.",
  goal: "هدف تريد الوصول إليه؛ استخدمه لتوضيح الاتجاه الذي تخدمه الأفكار.",
  problem: "مشكلة أو عائق؛ استخدمه لتحديد التحدي وربطه بأسبابه وحلوله.",
  resource: "كتاب أو اقتباس أو مصدر مساعد؛ استخدمه لربط الأفكار بمادتها المعرفية.",
  custom: "نوع تسمّيه بنفسك؛ استخدمه عندما لا تصف الأنواع الجاهزة فكرتك بدقة.",
};

const mapDateFormatter = new Intl.DateTimeFormat("ar", {
  day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit",
});
const formatMapDate = (timestamp: number) => mapDateFormatter.format(new Date(timestamp));

function MapThumbnail({ map }: { map: AtlasMap }) {
  if (!map.nodes.length) {
    return (
      <div role="img" aria-label={`معاينة ${map.title}: خريطة فارغة`} className="flex h-16 w-24 shrink-0 items-center justify-center rounded-md border bg-canvas text-muted-foreground">
        <Network className="h-5 w-5" />
      </div>
    );
  }
  const xs = map.nodes.map((n) => n.position.x);
  const ys = map.nodes.map((n) => n.position.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(240, Math.max(...xs) - minX + 240);
  const height = Math.max(110, Math.max(...ys) - minY + 110);
  const scale = Math.min(108 / width, 60 / height);
  const points = new Map(map.nodes.map((n) => [n.id, {
    x: 6 + (n.position.x - minX + 120) * scale,
    y: 6 + (n.position.y - minY + 55) * scale,
  }]));
  const rectWidth = Math.max(4, 220 * scale);
  const rectHeight = Math.max(3, 90 * scale);
  return (
    <div className="h-16 w-24 shrink-0 overflow-hidden rounded-md border bg-canvas">
      <svg role="img" aria-label={`معاينة ${map.title}`} viewBox="0 0 120 72" className="h-full w-full">
        <title>{map.title}</title>
        {map.edges.map((edge) => {
          const source = points.get(edge.source);
          const target = points.get(edge.target);
          if (!source || !target) return null;
          return <line key={edge.id} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke={edge.data?.color ?? "var(--edge)"} strokeWidth={0.9} opacity={0.75} />;
        })}
        {map.nodes.map((node) => {
          const point = points.get(node.id)!;
          return <rect key={node.id} x={point.x - rectWidth / 2} y={point.y - rectHeight / 2} width={rectWidth} height={rectHeight} rx={1.5} fill="var(--card)" stroke={node.data.color} strokeWidth={1.2} />;
        })}
      </svg>
    </div>
  );
}

function SaveBadge({ status }: { status: SaveStatus }) {
  if (status === "idle") return <span role="status" className="flex items-center gap-1 px-2 text-xs text-muted-foreground">لم يُحفظ بعد</span>;
  const map = {
    saved: { icon: <Check className="h-3.5 w-3.5" />, text: "تم الحفظ", cls: "text-muted-foreground" },
    saving: { icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, text: "جارٍ الحفظ…", cls: "text-highlight" },
    error: { icon: <AlertCircle className="h-3.5 w-3.5" />, text: "فشل الحفظ", cls: "text-destructive" },
  }[status];
  return <span role="status" className={`flex items-center gap-1 px-2 text-xs ${map.cls}`}>{map.icon}{map.text}</span>;
}

function ColorPicker({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button key={c} type="button" aria-label={c} onClick={() => onChange(c)}
          className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${value === c ? "border-foreground" : "border-transparent"}`}
          style={{ backgroundColor: c }} />
      ))}
    </div>
  );
}

function TypeSelect({ value, onChange }: { value: ConceptType; onChange: (t: ConceptType) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {NODE_TYPES.map((t) => {
        const Icon = TYPE_ICONS[t.value];
        return (
          <button key={t.value} type="button" onClick={() => onChange(t.value)}
            className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-xs transition-colors ${value === t.value ? "border-highlight bg-accent text-accent-foreground" : "hover:bg-muted"}`}>
            <Icon className="h-3.5 w-3.5" style={{ color: TYPE_COLORS[t.value] }} />{t.label}
          </button>
        );
      })}
    </div>
  );
}

function AddNodeDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (d: Partial<ConceptData>) => void }) {
  const empty = { title: "", description: "", type: "concept" as ConceptType, customType: "", color: TYPE_COLORS.concept, url: "" };
  const [f, setF] = useState(empty);
  useEffect(() => { if (open) setF(empty); }, [open]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    onCreate({ ...f, title: f.title.trim() });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader className="text-start">
            <DialogTitle>عقدة جديدة</DialogTitle>
            <DialogDescription>ستظهر في وسط اللوحة ويمكنك سحبها بحرية.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5"><Label>النوع</Label><TypeSelect value={f.type} onChange={(type) => setF({ ...f, type, color: TYPE_COLORS[type] })} /></div>
          {f.type === "custom" && <Input placeholder="اسم النوع المخصص" value={f.customType} onChange={(e) => setF({ ...f, customType: e.target.value })} />}
          <div className="space-y-1.5"><Label htmlFor="nt">العنوان</Label><Input id="nt" autoFocus required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="nd">الوصف (اختياري)</Label><Textarea id="nd" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="nu">رابط (اختياري)</Label><Input id="nu" dir="ltr" type="url" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>اللون</Label><ColorPicker colors={NODE_COLORS} value={f.color} onChange={(color) => setF({ ...f, color })} /></div>
          <DialogFooter className="gap-2 sm:justify-start">
            <Button type="submit" disabled={!f.title.trim()}>إضافة</Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b px-4 py-3">
      <h3 className="font-semibold">{title}</h3>
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onClose} aria-label="إغلاق"><X className="h-4 w-4" /></Button>
    </div>
  );
}

function NodeEditor({ node, onChange, onDelete, onDuplicate, onClose }: { node: ConceptNode; onChange: (p: Partial<ConceptData>) => void; onDelete: () => void; onDuplicate: () => void; onClose: () => void }) {
  const d = node.data;
  return (
    <div>
      <PanelHeader title={`تعديل: ${typeLabel(d)}`} onClose={onClose} />
      <div className="space-y-4 p-4">
        <p className="text-xs text-muted-foreground">تُحفظ التعديلات تلقائيًا أثناء الكتابة.</p>
        <div className="space-y-1.5"><Label htmlFor="et">العنوان</Label><Input id="et" value={d.title} onChange={(e) => onChange({ title: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="ed">الوصف</Label><Textarea id="ed" rows={4} value={d.description} onChange={(e) => onChange({ description: e.target.value })} /></div>
        <div className="space-y-1.5"><Label>النوع</Label><TypeSelect value={d.type} onChange={(type) => onChange({ type })} /></div>
        {d.type === "custom" && <Input placeholder="اسم النوع المخصص" value={d.customType} onChange={(e) => onChange({ customType: e.target.value })} />}
        <div className="space-y-1.5"><Label htmlFor="eu">الرابط</Label><Input id="eu" dir="ltr" placeholder="https://" value={d.url} onChange={(e) => onChange({ url: e.target.value })} /></div>
        <div className="space-y-1.5"><Label>اللون</Label><ColorPicker colors={NODE_COLORS} value={d.color} onChange={(color) => onChange({ color })} /></div>
        <p className="text-xs text-muted-foreground">أُنشئت {new Date(d.createdAt).toLocaleString("ar")} · آخر تعديل {new Date(d.updatedAt).toLocaleString("ar")}</p>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onDuplicate} className="gap-1.5"><Copy className="h-4 w-4" /> تكرار</Button>
          <Button variant="outline" size="sm" onClick={onDelete} className="gap-1.5 text-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /> حذف العقدة</Button>
        </div>
      </div>
    </div>
  );
}

function EdgeEditor({ edge, from, to, onChange, onDelete, onClose }: { edge: RelationEdge; from: string; to: string; onChange: (p: Partial<RelationData>) => void; onDelete: () => void; onClose: () => void }) {
  const d = edge.data!;
  return (
    <div>
      <PanelHeader title="تعديل العلاقة" onClose={onClose} />
      <div className="space-y-4 p-4">
        <div className="rounded-md bg-muted p-3 text-sm"><b>{from}</b> <span className="text-muted-foreground">←</span> <b>{to}</b></div>
        <div className="space-y-1.5"><Label htmlFor="rl">اسم العلاقة</Label><Input id="rl" autoFocus value={d.label} onChange={(e) => onChange({ label: e.target.value })} /></div>
        <div className="flex flex-wrap gap-1.5">
          {RELATION_PRESETS.map((p) => (
            <button key={p} type="button" onClick={() => onChange({ label: p })} className={`rounded-full border px-2.5 py-1 text-xs ${d.label === p ? "border-highlight bg-accent" : "hover:bg-muted"}`}>{p}</button>
          ))}
        </div>
        <div className="space-y-1.5"><Label>اللون</Label><ColorPicker colors={EDGE_COLORS} value={d.color} onChange={(color) => onChange({ color })} /></div>
        <Button variant="outline" size="sm" onClick={onDelete} className="gap-1.5 text-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /> حذف العلاقة</Button>
      </div>
    </div>
  );
}
