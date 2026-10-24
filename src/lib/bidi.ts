// تقسيم نص عربي فيه تعابير لاتينية أو رياضية (مثل «T = 1» أو «U = R × I» أو «12 V»)
// إلى قطع عربية وتعابير تُعرض من اليسار إلى اليمين (انظر BidiText).
// الحروف اليونانية (ω، φ، α، τ، Ω...) والجذر √ والدرجة ° جزء من التعبير، مثل «x = X √2 sin(ωt + φ)».
const EXPRESSION = /[A-Za-z0-9Ͱ-Ͽ√][A-Za-z0-9Ͱ-Ͽ̄ =≠×+\-−/().,_µ√°′²³]*[A-Za-z0-9Ͱ-Ͽ̄)µ°′²³]|[A-Za-z0-9Ͱ-Ͽ]/g;

const count = (s: string, ch: string) => s.split(ch).length - 1;

export function splitBidi(text: string): (string | { ltr: string })[] {
  const parts: (string | { ltr: string })[] = [];
  let last = 0;
  for (const match of text.matchAll(EXPRESSION)) {
    const start = match.index ?? 0;
    let expr = match[0];
    // «(حوالي 1.1 s)»: القوس المفتوح في الجزء العربي، فلا نأخذ القوس المغلق في التعبير،
    // وإلا انعكس اتجاهه بالنسبة لنظيره. نحذف كل قوس مغلق زائد في آخر التعبير.
    while (expr.endsWith(")") && count(expr, ")") > count(expr, "(")) expr = expr.slice(0, -1).trimEnd();
    if (start > last) parts.push(text.slice(last, start));
    parts.push({ ltr: expr });
    last = start + expr.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
