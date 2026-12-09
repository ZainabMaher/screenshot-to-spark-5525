import { arrangeMap } from "./layout";
import { blankMap, makeEdge, makeNode, TYPE_COLORS, type AtlasMap, type ConceptType } from "./model";

type TNode = { key: string; title: string; type: ConceptType; description?: string };
type TEdge = [from: string, to: string, label: string];
export type MapTemplate = { id: string; title: string; description: string; nodes: TNode[]; edges: TEdge[] };

const EDGE_BLUE = "#2563eb";

export const MAP_TEMPLATES: MapTemplate[] = [
  {
    id: "lecture",
    title: "خريطة دراسة لمحاضرة",
    description: "نظّم عنوان المحاضرة وأفكارها الرئيسية مع التعريفات والأمثلة وأسئلة المراجعة.",
    nodes: [
      { key: "t", title: "عنوان المحاضرة", type: "concept", description: "اكتب هنا موضوع المحاضرة واسم المقرر." },
      { key: "i1", title: "الفكرة الرئيسية الأولى", type: "concept", description: "أهم ما شرحه المحاضر في الجزء الأول." },
      { key: "i2", title: "الفكرة الرئيسية الثانية", type: "concept", description: "الفكرة التي بُنيت على الأولى." },
      { key: "i3", title: "الفكرة الرئيسية الثالثة", type: "concept", description: "تطبيق أو امتداد للأفكار السابقة." },
      { key: "def", title: "تعريفات أساسية", type: "resource", description: "المصطلحات الجديدة وتعريفها بدقة كما وردت." },
      { key: "ex", title: "أمثلة توضيحية", type: "project", description: "أمثلة من المحاضرة أو من الواقع تثبّت الفهم." },
      { key: "q", title: "أسئلة للمراجعة", type: "question", description: "ما الذي قد يأتي في الاختبار؟ اكتب أسئلتك هنا." },
    ],
    edges: [["t", "i1", "يتضمن"], ["t", "i2", "يتضمن"], ["t", "i3", "يتضمن"], ["i1", "def", "يعتمد على"], ["i2", "ex", "يوضحه"], ["i3", "ex", "يوضحه"], ["t", "q", "يُراجع بـ"]],
  },
  {
    id: "graduation",
    title: "خريطة مشروع تخرج",
    description: "من الفكرة والمشكلة إلى الأهداف والمنهجية والأدوات والمخرجات والجدول الزمني.",
    nodes: [
      { key: "idea", title: "فكرة المشروع", type: "project", description: "وصف مختصر لما ستبنيه أو تدرسه." },
      { key: "prob", title: "المشكلة", type: "problem", description: "ما المشكلة التي يعالجها المشروع ولمن؟" },
      { key: "goals", title: "الأهداف", type: "goal", description: "أهداف محددة وقابلة للقياس." },
      { key: "method", title: "المنهجية", type: "concept", description: "خطوات العمل وطريقة جمع البيانات أو التطوير." },
      { key: "tools", title: "الأدوات", type: "resource", description: "البرمجيات والأجهزة والمراجع المستخدمة." },
      { key: "out", title: "المخرجات المتوقعة", type: "goal", description: "النظام أو التقرير أو النموذج النهائي." },
      { key: "time", title: "الجدول الزمني", type: "custom", description: "مراحل العمل ومواعيد التسليم مع المشرف." },
    ],
    edges: [["idea", "prob", "يعالج"], ["idea", "goals", "يسعى إلى"], ["goals", "method", "تتحقق عبر"], ["method", "tools", "يستخدم"], ["method", "out", "يؤدي إلى"], ["idea", "time", "يُنظَّم وفق"]],
  },
  {
    id: "research",
    title: "خريطة بحث علمي",
    description: "رتّب سؤال البحث والفرضية والأدبيات والمنهج وصولًا إلى النتائج والاستنتاج.",
    nodes: [
      { key: "q", title: "سؤال البحث", type: "question", description: "السؤال الذي يحاول البحث الإجابة عنه." },
      { key: "h", title: "الفرضية", type: "concept", description: "الإجابة المتوقعة القابلة للاختبار." },
      { key: "lit", title: "الأدبيات السابقة", type: "resource", description: "الدراسات والمراجع التي تناولت الموضوع." },
      { key: "m", title: "المنهج", type: "project", description: "تصميم الدراسة والعينة وأدوات القياس." },
      { key: "r", title: "النتائج", type: "concept", description: "ما أظهرته البيانات بعد التحليل." },
      { key: "c", title: "الاستنتاج", type: "goal", description: "ماذا تعني النتائج؟ وما التوصيات؟" },
    ],
    edges: [["q", "h", "يقترح"], ["q", "lit", "يستند إلى"], ["h", "m", "يُختبر بـ"], ["m", "r", "يؤدي إلى"], ["r", "c", "يدعم"], ["lit", "h", "يدعم"]],
  },
  {
    id: "brainstorm",
    title: "خريطة عصف ذهني",
    description: "موضوع مركزي تتفرع منه أفكار متعددة وأسئلة ومشكلات تستحق التفكير.",
    nodes: [
      { key: "c", title: "الموضوع الرئيسي", type: "concept", description: "اكتب الفكرة أو التحدي الذي تفكر فيه." },
      { key: "a", title: "فكرة أولى", type: "concept" },
      { key: "b", title: "فكرة ثانية", type: "concept" },
      { key: "d", title: "فكرة ثالثة", type: "concept" },
      { key: "e", title: "فكرة جريئة", type: "custom", description: "فكرة غير تقليدية، لا تحكم عليها الآن." },
      { key: "p", title: "عقبة محتملة", type: "problem" },
      { key: "w", title: "ماذا لو...؟", type: "question" },
      { key: "g", title: "ما نريد الوصول إليه", type: "goal" },
    ],
    edges: [["c", "a", "يتفرع إلى"], ["c", "b", "يتفرع إلى"], ["c", "d", "يتفرع إلى"], ["c", "e", "يتفرع إلى"], ["c", "p", "يواجه"], ["c", "w", "يثير"], ["c", "g", "يهدف إلى"]],
  },
  {
    id: "book",
    title: "خريطة تلخيص كتاب أو رواية",
    description: "العنوان والمؤلف والشخصيات والأحداث والمواضيع وأهم الاقتباسات في مكان واحد.",
    nodes: [
      { key: "t", title: "العنوان والمؤلف", type: "resource", description: "اسم الكتاب ومؤلفه وسنة النشر." },
      { key: "p1", title: "الشخصية الرئيسية", type: "person", description: "صفاتها ودوافعها وتطورها." },
      { key: "p2", title: "شخصية مؤثرة", type: "person", description: "علاقتها بالشخصية الرئيسية." },
      { key: "ev", title: "الأحداث الرئيسية", type: "project", description: "البداية والعقدة والحل بإيجاز." },
      { key: "th", title: "الأفكار والمواضيع", type: "concept", description: "الرسائل التي يطرحها العمل." },
      { key: "qu", title: "اقتباسات مهمة", type: "resource", description: "اقتباسات تلخص روح الكتاب مع رقم الصفحة." },
    ],
    edges: [["t", "p1", "يقدّم"], ["t", "ev", "يروي"], ["p1", "p2", "يتأثر بـ"], ["ev", "th", "تكشف عن"], ["t", "th", "يناقش"], ["qu", "th", "يعبّر عن"]],
  },
];

export function mapFromTemplate(template: MapTemplate): AtlasMap {
  const map = blankMap(template.title);
  const ids = new Map<string, string>();
  map.nodes = template.nodes.map((n) => {
    const node = makeNode({ title: n.title, type: n.type, color: TYPE_COLORS[n.type], description: n.description ?? "" }, { x: 0, y: 0 });
    ids.set(n.key, node.id);
    return node;
  });
  map.edges = template.edges.flatMap(([from, to, label]) => {
    const s = ids.get(from);
    const t = ids.get(to);
    return s && t ? [makeEdge(s, t, label, EDGE_BLUE)] : [];
  });
  return { ...map, ...arrangeMap(map.nodes, map.edges) };
}
