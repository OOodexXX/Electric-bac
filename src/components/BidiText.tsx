import { Fragment } from "react";
import { splitBidi } from "@/lib/bidi";

// نص عربي فيه تعابير لاتينية أو رياضية (مثل «T = 1» أو «U = R × I» أو «12 V»):
// نعزل كل تعبير في <bdi dir="ltr"> حتى لا ينقلب ترتيبه داخل الجملة العربية فيُقرأ «1 = T».
export function BidiText({ text }: { text: string }) {
  return (
    <>
      {splitBidi(text).map((p, i) =>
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
