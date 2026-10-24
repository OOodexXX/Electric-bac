import { Fragment } from "react";

// نص عربي فيه تعابير لاتينية أو رياضية (مثل «T = 1» أو «U = R × I» أو «12 V»):
// نعزل كل تعبير في <bdi dir="ltr"> حتى لا ينقلب ترتيبه داخل الجملة العربية فيُقرأ «1 = T».
const EXPRESSION = /[A-Za-z0-9][A-Za-z0-9̄ =×+\-−/().,Ωµ]*[A-Za-z0-9̄)Ωµ]|[A-Za-z0-9]/g;

export function BidiText({ text }: { text: string }) {
  const parts: (string | { ltr: string })[] = [];
  let last = 0;
  for (const match of text.matchAll(EXPRESSION)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    parts.push({ ltr: match[0] });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <bdi key={i} dir="ltr">
            {p.ltr}
          </bdi>
        ),
      )}
    </>
  );
}
