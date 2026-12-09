import katex from "katex";
import { Marked, type Tokens } from "marked";
import { splitBidi } from "../bidi";

// تحويل Markdown الدرس إلى HTML يُعرض في الخادم.
// - المعادلات: $…$ داخل السطر و $$…$$ في سطر مستقل، بـ KaTeX، داخل عنصر dir="ltr".
// - التعابير اللاتينية داخل النص العربي (مثل «حساس S1» أو «12 V») تُعزل في <bdi dir="ltr">
//   كما في BidiText، حتى لا ينقلب ترتيبها.
// - كتل الشيفرة (إزاحة 4 مسافات) تُعرض في <pre dir="ltr">.
// - الجداول تُلف بعنصر قابل للتمرير أفقيًا، حتى لا تتجاوز عرض الهاتف.
// المحتوى موثوق (ملفات المشروع). عند نقله إلى Firestore وتحريره من لوحة الإدارة يجب تنقية HTML.

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const unescapeHtml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function bidi(text: string): string {
  return splitBidi(text)
    .map((p) => (typeof p === "string" ? escapeHtml(p) : `<bdi dir="ltr">${escapeHtml(p.ltr)}</bdi>`))
    .join("");
}

const math = (tex: string, displayMode: boolean) =>
  katex.renderToString(tex, { displayMode, throwOnError: true, output: "htmlAndMathml" });

const marked = new Marked({ gfm: true, async: false });
marked.use({
  extensions: [
    {
      name: "mathBlock",
      level: "block",
      start: (src) => src.indexOf("$$"),
      tokenizer(src) {
        const m = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src);
        if (m) return { type: "mathBlock", raw: m[0], text: m[1].trim() };
      },
      renderer: (token) => `<div dir="ltr" class="math-block">${math(token.text, true)}</div>\n`,
    },
    {
      name: "mathInline",
      level: "inline",
      start: (src) => src.indexOf("$"),
      tokenizer(src) {
        const m = /^\$([^$\n]+?)\$/.exec(src);
        if (m) return { type: "mathInline", raw: m[0], text: m[1].trim() };
      },
      renderer: (token) => `<span dir="ltr" class="math">${math(token.text, false)}</span>`,
    },
  ],
  renderer: {
    text(token: Tokens.Text | Tokens.Escape) {
      if ("tokens" in token && token.tokens) return this.parser.parseInline(token.tokens);
      const raw = "escaped" in token && token.escaped ? unescapeHtml(token.text) : token.text;
      return bidi(raw);
    },
    codespan({ text }: Tokens.Codespan) {
      return `<code dir="ltr">${text}</code>`;
    },
    // كتل الشيفرة (برامج PIC بلغة المجمع مثلًا): تُكتب بإزاحة 4 مسافات لأن ملفات الدروس
    // لا تقبل علامة \`، وتُعرض من اليسار إلى اليمين.
    code({ text }: Tokens.Code) {
      return `<pre dir="ltr" class="code-block"><code>${escapeHtml(text.replace(/\n+$/, ""))}</code></pre>\n`;
    },
    table(token: Tokens.Table) {
      const cell = (c: Tokens.TableCell, tag: "th" | "td") => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
      const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
      const body = token.rows.map((row) => `<tr>${row.map((c) => cell(c, "td")).join("")}</tr>`).join("");
      return `<div class="table-scroll"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>\n`;
    },
  },
});

export function renderLessonMarkdown(markdown: string): string {
  return marked.parse(markdown) as string;
}
