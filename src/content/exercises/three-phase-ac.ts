// تمارين المحور 5: التيار المتناوب ثلاثي الأطوار.
// كتبها المساعد (ديسمبر 2026). بعضها مبني على أمثلة وأسئلة «ملخص الأتمتة والطاقة» الذي أرسله صاحب المنصة،
// مع تغيير القيم. تحتاج مراجعة أستاذ.
// الصيغة: انظر src/lib/exercises/parse.ts. الصعوبة بالنجوم: [★] الأسهل إلى [★★★★] الأصعب.

export default String.raw`
---
axis: three-phase-ac
status: draft
source: كتبها المساعد، وبعضها مبني على أمثلة وأسئلة «ملخص الأتمتة والطاقة» (أرسله صاحب المنصة) مع تغيير القيم.
---

## three-phase-production

### الدور والنبض [★]

شبكة ثلاثية الأطوار $V = 230\ \text{V}$، $f = 50\ \text{Hz}$.

1. احسب $T$ و $\omega$ و $V_{max}$.
2. ما فرق الطور بين $v_1$ و $v_2$ بالدرجات وبالراديان؟ وما الزمن الموافق له؟

<details>
<summary>الحل المفصل</summary>

**1.** $T = 1/50 = 20\ \text{ms}$، $\omega = 2\pi \times 50 \approx 314\ \text{rad/s}$، $V_{max} = 230\sqrt{2} \approx 325\ \text{V}$.

**2.** $120^\circ = 2\pi/3\ \text{rad}$، والزمن $T/3 \approx 6.67\ \text{ms}$.

[جرّب الدارة في المختبر ←](/lab?template=three-phase-voltages)

</details>

### القيم اللحظية [★★]

بالشبكة نفسها، ومع $v_1 = 325\sin(\omega t)$:

1. اكتب $v_2(t)$ و $v_3(t)$.
2. احسب $v_1$ و $v_2$ و $v_3$ عند $t = 5\ \text{ms}$.
3. تحقق من أن مجموعها صفر.

<details>
<summary>الحل المفصل</summary>

**1.** $v_2 = 325\sin(\omega t - 2\pi/3)$ و $v_3 = 325\sin(\omega t - 4\pi/3)$.

**2.** عند $t = 5\ \text{ms}$: $\omega t = \pi/2$ ($90^\circ$).

- $v_1 = 325\sin 90^\circ = 325\ \text{V}$.
- $v_2 = 325\sin(-30^\circ) = -162.5\ \text{V}$.
- $v_3 = 325\sin(-150^\circ) = -162.5\ \text{V}$.

**3.** $325 - 162.5 - 162.5 = 0$.

</details>

## fresnel

### من البسيط إلى المركب [★]

1. $V = 133\ \text{V}$. احسب $U$.
2. $U = 690\ \text{V}$. احسب $V$.
3. ما الزاوية بين $\vec{U_{12}}$ و $\vec{V_1}$؟

<details>
<summary>الحل المفصل</summary>

**1.** $U = 133\sqrt{3} \approx 230\ \text{V}$.

**2.** $V = 690/\sqrt{3} \approx 398\ \text{V}$.

**3.** $30^\circ$، و $\vec{U_{12}}$ متقدم على $\vec{V_1}$.

![تمثيل فرينل](/lessons/three-phase-ac/fresnel-three-phase.svg)

[جرّب الدارة في المختبر ←](/lab?template=fresnel-voltages)

</details>

### إثبات العلاقة [★★★]

باستعمال تمثيل فرينل وقانون الكوسينوس (أو بإسقاط الأشعة)، أثبت أن $U = \sqrt{3}\, V$.

<details>
<summary>الحل المفصل</summary>

$\vec{U_{12}} = \vec{V_1} - \vec{V_2}$. المثلث المكوّن من الشعاعين $\vec{V_1}$ و $\vec{V_2}$ (طول كل منهما $V$ والزاوية بينهما $120^\circ$) ضلعه الثالث $U$:

$$U^2 = V^2 + V^2 - 2V^2\cos 120^\circ = 2V^2 + V^2 = 3V^2$$

$$U = \sqrt{3}\, V$$

**طريقة الإسقاط:** المثلث متساوي الساقين بزاويتي قاعدة $30^\circ$، ونصف القاعدة $V\cos 30^\circ = V\sqrt{3}/2$، فالقاعدة $U = V\sqrt{3}$.

</details>

## star-coupling

### مقاومات نجمية [★★]

ثلاث مقاومات $R = 60\ \Omega$ مقرونة نجميًا على شبكة 230 V / 400 V.

![الإقران النجمي](/lessons/three-phase-ac/star-coupling.svg)

1. احسب التوتر على كل مقاومة وتيار الخط.
2. احسب الاستطاعة الكلية.
3. انقطع سلك الطور L3 والمحايد موصول: ماذا يحدث للمقاومتين الأخريين؟

<details>
<summary>الحل المفصل</summary>

**1.** $V = 400/\sqrt{3} \approx 230.9\ \text{V}$، و $I = 230.9/60 \approx 3.85\ \text{A}$.

**2.** $P = 3V^2/R = 3 \times 230.9^2 / 60 \approx 2667\ \text{W}$.

**3.** لا يتغير شيء لهما: كل واحدة تبقى بين طورها والمحايد تحت 230.9 V. المحايد يحمل الآن تيارًا لأن الحمولة صارت غير متزنة.

[جرّب الدارة في المختبر ←](/lab?template=star-balanced)

</details>

### حمولة تحريضية نجمية [★★★]

حمولة متزنة: كل عنصر ممانعته $Z = 40\ \Omega$ ومعامل استطاعته $\cos\varphi = 0.8$ (تحريضي)، مقرونة نجميًا على 400 V.

1. احسب تيار الخط.
2. احسب $P$ و $Q$ و $S$.

<details>
<summary>الحل المفصل</summary>

**1.** $V \approx 230.9\ \text{V}$، $I = 230.9/40 \approx 5.77\ \text{A}$.

**2.**

$$P = \sqrt{3} \times 400 \times 5.77 \times 0.8 \approx 3200\ \text{W}$$

$$Q = \sqrt{3} \times 400 \times 5.77 \times 0.6 \approx 2400\ \text{var} \qquad S \approx 4000\ \text{VA}$$

</details>

## delta-coupling

### الحمولة نفسها مثلثيًا [★★]

العناصر نفسها ($Z = 40\ \Omega$، $\cos\varphi = 0.8$) مقرونة الآن مثلثيًا على 400 V.

![الإقران المثلثي](/lessons/three-phase-ac/delta-coupling.svg)

1. احسب $J$ و $I$.
2. احسب $P$، وقارنها بالنجمي (3200 W).

<details>
<summary>الحل المفصل</summary>

**1.** $J = 400/40 = 10\ \text{A}$، $I = \sqrt{3} \times 10 \approx 17.32\ \text{A}$.

**2.** $P = \sqrt{3} \times 400 \times 17.32 \times 0.8 \approx 9600\ \text{W} = 3 \times 3200$.

[جرّب الدارة في المختبر ←](/lab?template=delta-balanced)

</details>

### أي إقران نختار؟ [★★★]

الشبكة 230 V / 400 V. لكل جهاز، اختر الإقران المناسب وعلّل:

1. فرن بثلاث مقاومات، كل مقاومة مكتوب عليها 230 V.
2. سخان بثلاث مقاومات، كل مقاومة مكتوب عليها 400 V.
3. ماذا يحدث لو وصلنا مقاومات الفرن (230 V) مثلثيًا؟

<details>
<summary>الحل المفصل</summary>

**1.** نجمي: كل مقاومة ترى $V = 230\ \text{V}$.

**2.** مثلثي: كل مقاومة ترى $U = 400\ \text{V}$.

**3.** ترى كل مقاومة 400 V بدل 230 V: الاستطاعة تتضاعف ثلاث مرات ($(400/230)^2 \approx 3$)، فتتلف المقاومات.

</details>

## three-phase-power

### استطاعات محرك [★★]

محرك ثلاثي على شبكة 400 V، تيار الخط 12 A، $\cos\varphi = 0.82$.

1. احسب $S$ و $P$ و $Q$.
2. تحقق من $S^2 = P^2 + Q^2$.

<details>
<summary>الحل المفصل</summary>

**1.** $S = \sqrt{3} \times 400 \times 12 \approx 8314\ \text{VA}$.

$P = 8314 \times 0.82 \approx 6817\ \text{W}$، و $\sin\varphi = \sqrt{1 - 0.82^2} \approx 0.572$، فـ $Q \approx 4759\ \text{var}$.

**2.** $\sqrt{6817^2 + 4759^2} \approx 8314$. ✓

[جرّب الدارة في المختبر ←](/lab?template=three-phase-power)

</details>

## two-wattmeter

### قراءة سالبة [★★★]

حمولة متزنة على شبكة 400 V. قراءتا الواطمترين: $W_1 = 4200\ \text{W}$ و $W_2 = -600\ \text{W}$.

![طريقة الواطمترين](/lessons/three-phase-ac/two-wattmeter.svg)

1. احسب $P$ و $Q$.
2. احسب $\cos\varphi$. لماذا كانت إحدى القراءتين سالبة؟
3. احسب تيار الخط.

<details>
<summary>الحل المفصل</summary>

**1.** نجمع القراءات بإشاراتها:

$$P = 4200 + (-600) = 3600\ \text{W} \qquad Q = \sqrt{3}\left(4200 - (-600)\right) \approx 8314\ \text{var}$$

**2.** $\tan\varphi = 8314/3600 \approx 2.31$، فـ $\cos\varphi \approx 0.40$. القراءة السالبة تظهر عندما يكون $\cos\varphi < 0.5$.

**3.** $I = P / (\sqrt{3}\, U \cos\varphi) = 3600 / (\sqrt{3} \times 400 \times 0.397) \approx 13.1\ \text{A}$.

[جرّب الدارة في المختبر ←](/lab?template=two-wattmeter)

</details>

### بطارية مكثفات لورشة [★★★★]

ورشة على شبكة 400 V، 50 Hz، تستهلك $P = 20\ \text{kW}$ بـ $\cos\varphi = 0.7$ (تحريضي). نريد رفعه إلى 0.93.

1. احسب $Q_c$ اللازمة.
2. احسب سعة كل مكثف إذا قُرنت البطارية مثلثيًا.
3. احسب تيار الخط قبل التحسين وبعده، والنسبة المئوية للانخفاض.
4. لو قُرنت المكثفات نجميًا، كم تصبح سعة كل مكثف؟

<details>
<summary>الحل المفصل</summary>

**1.** $\tan\varphi = \tan(\arccos 0.7) \approx 1.020$، و $\tan\varphi' \approx 0.395$:

$$Q_c = 20\,000\left(1.020 - 0.395\right) \approx 12\,500\ \text{var}$$

**2.**

$$C_\Delta = \frac{12\,500}{3 \times 400^2 \times 314} \approx 82.9\ \mu\text{F}$$

**3.**

$$I = \frac{20\,000}{\sqrt{3} \times 400 \times 0.7} \approx 41.2\ \text{A} \qquad I' = \frac{20\,000}{\sqrt{3} \times 400 \times 0.93} \approx 31.0\ \text{A}$$

الانخفاض حوالي $(41.2 - 31.0)/41.2 \approx 25\%$.

**4.** $C_Y = 3\, C_\Delta \approx 249\ \mu\text{F}$.

[جرّب الدارة في المختبر ←](/lab?template=power-factor-correction)

</details>
`;
