import { createFileRoute } from "@tanstack/react-router";
import AtlasApp from "@/atlas/AtlasApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "أطلس المفاهيم — مساحة تفكير بصرية" },
      { name: "description", content: "ارسم أفكارك ومفاهيمك على لوحة حرة واربطها بعلاقات مسمّاة. يُحفظ كل شيء في متصفحك." },
      { property: "og:title", content: "أطلس المفاهيم" },
      { property: "og:description", content: "مساحة تفكير بصرية حرة لربط الأفكار بعلاقات ذات معنى." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AtlasApp,
});
