# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Phase 1, tasks 1–3 are done. Task 1 built the Next.js skeleton: RTL layout, Arabic font, color tokens and main navigation. Task 2 added the curriculum data model, draft data, the `/curriculum` axes page and the `/curriculum/[axisSlug]` pages. Task 3 added the lesson page frame at `/curriculum/[axisSlug]/[lessonSlug]` with the 10 spec tabs. It has no lesson content yet: the owner hasn't prepared lessons, so don't write lesson content unless asked. The lab has the `/lab` circuit editor, a DC simulation engine with a working Run button, the electron-motion / current-direction animation, and logic simulation (inputs, gates, indicators, clock, flip-flops, counter, shift register, timing diagram). Firebase and accounts don't exist yet. The other sections are explicit "not built yet" placeholders.

Reference docs:

- `docs/spec.md` — the authoritative spec (Arabic) for **Kahraba Bac**, an interactive Arabic (RTL) learning platform for Algerian 3rd-year secondary students, *Technique Mathématique – Génie Électrique*, preparing for the Bac. Read it before any design or implementation decision; section numbers below refer to it.
- `docs/anual program.png` — screenshot of a lesson list for the year (memory function, synchronous flip-flops, registers, async counters, timers/Temporisateurs, PIC16F84 programming, single-phase transformer, power amplifiers, three-phase AC, motors, power supply / energy conversion, multi-task GRAFCET). Treat it as a reference input for the curriculum map, **not** the official program.
- `docs/decisions.md` — dated owner decisions that change or clarify the spec. They take precedence over `spec.md`.
- `docs/curriculum.md` — the curriculum from the **official 2026/2027 progression plan** the owner provided: 9 learning units and 77 sessions, one lesson per session, with session numbers and hours. It is not provisional. It supersedes both spec §7's 8 axes and the 2023 distribution in `docs/document.pdf`. That PDF is third-party material: keep it out of git and never serve it.

## Where we left off (update this section at the end of every task)

Last updated 2026-10-24 (after three-phase stage 3: powers, two wattmeters and power-factor correction; the three-phase plan is complete, the owner's stage 1 notes are still pending). Everything below is committed on `main`.

- **Done:**
  - Site skeleton and navigation.
  - Curriculum: the official 2026/2027 plan, with axis pages and lesson pages that have 10 tabs and no content yet.
  - Lab: editor with 49 elements, 44 of them simulated (not yet: op-amp, the two proximity sensors, the two motors); DC engine with electron/current animation; capacitor and inductor over time (RC/RL) with voltage/current curves; logic engine with clock, flip-flops, counters, registers and a timing diagram. The time and flow panels are collapsible.
  - NE555 (sessions 5, 6, 14): a behavioral model in the DC engine, tested against the astable and monostable formulas. In the lab it runs in time, its OUT is plotted, and an internals panel is shown. High frequencies are not supported.
  - Mixed logic + electrical circuits: the engine bridge (`mixed.ts`, tested) runs in the lab. Logic is 5 V only and logic elements have no supply pins. In the browser, a mixed circuit's simulated time runs at about 80 % of real time (≈ 0.5 ms per step against a 1 ms budget), so values stay correct but the clock looks slower.
  - 43 circuit templates linked to lessons:
    - «المؤجلات و NE555»: RC charge/discharge (session 12), NE555 astable (5, 6) and monostable (5, 14), and the counting timer «مؤجلة بالعد» (13, a mixed circuit).
    - «الثنائيات والترانزستورات»: LED + protection resistor, transistor switch (64), Darlington vs NPN (67), MOSFET switch (66), and a power interface logic → NPN → relay → lamp (64, mixed).
    - «التيار المتناوب والتقويم»: half-wave, Graetz bridge, and bridge + filter capacitor (45). They use ideal diodes (threshold 0 V, an owner decision) so results match the lesson formulas.
    - Transformer (same category): principle (40), no-load test and short-circuit test (41), load: voltage drop and efficiency (42).
    - Thyristor and triac (same category): controlled half-wave rectifier (43, 44), mixed bridge (44, 45), triac dimmer (68), optotriac interface to a 230 V lamp (68, mixed). Elements are ideal (VT = 0 V, a tiny IH) so results match the lesson formulas.
    - «التيار ثلاثي الأطوار»: simple and line voltages (46), Fresnel diagram of the six voltages (47), balanced star (48), unbalanced star with or without the neutral (48), balanced delta (49), powers P, Q, S on an RL star (50), the two-wattmeter method (51) and power-factor correction with a delta capacitor bank (51), all on 230 V / 400 V.
  - AC (sessions 40–45 and 68). Stage 1: the AC source, the oscilloscope (scope panel with Umax/Umin/Umoy/Ueff), DC/AC meter modes (average/RMS over one period), and slow motion (one period per second by default), tested in `ac.test.ts`. Stage 2: the single-phase transformer (Kapp model) and AC power on the wattmeter (P, S, cos φ), tested in `transformer.test.ts`. Stage 3: thyristor, triac, optotriac and the gate-pulse generator (firing angle α), tested in `thyristor.test.ts`. Not supported: class B (65, needs a PNP), motors.
  - Three-phase AC (sessions 46–51), in three stages approved by the owner: (1) the three-phase source and the star / delta templates; (2) the «تمثيل فرينل» panel: every voltmeter/ammeter on AC carries a `phasor` (fundamental by DFT over the last full period), template `fresnel-voltages` (47); (3) the wattmeter also gives φ and Q from the phasors, and templates for powers (50), two wattmeters and power-factor correction (51), where an RL load (R = 40 Ω, Lω = 30 Ω, cos φ = 0.8) stands in for a motor. Tested against P = √3 U I cos φ, P = P1 + P2, Q = √3 (P1 − P2), and Q′ = Q − 3 U² C ω (C = 7.2 µF gives cos φ′ ≈ 0.95).
  - Real 404s for unknown curriculum URLs.
  - Diodes, LED, Zener, NPN, Darlington, N-MOSFET and the relay (default threshold 0.7 V; the owner may ask for 0.6 V), tested in `diodes.test.ts` and `transistors.test.ts`. In the lab: LED glow, a state badge on each element, the relay contact drawn closed when energized, the values in the properties panel and an ideal-model note. Op-amps are not done.
- **Nothing in progress.**
- **Waiting on the owner:**
  - Their notes on three-phase stage 1 (the source and the four star / delta templates). They said they have some; they asked to go ahead with stages 2 and 3 first. Ask for them.
  - Review the template explanations (all `draft`, including the NE555, electronics, rectifier, transformer, thyristor/triac and three-phase templates) and the French terms in `draft-data.ts`.
  - Prepare lesson content (don't write lesson text unless asked).
  - Answer the open questions on Bac factory videos in `docs/decisions.md` (GRAFCET highlighting, fault scenarios, who makes the videos).
- **Candidate next tasks.** Propose one, then wait for the owner's choice:
  1. The three-phase asynchronous motor (axis 6, sessions 52+): rotating field, slip, powers. Needs an owner-approved model first (e.g. the per-phase equivalent circuit with a slip-dependent resistance).
  2. Speed up mixed circuits so they keep real time (e.g. adaptive dt bounded by the circuit's smallest time constant).
  3. Phase 1 foundation still missing: Firebase project + accounts, exercise bank with grading, student progress/dashboard, admin panel, full home page. The owner must create the Firebase project; give them step-by-step instructions. The owner wants this done last.
- **Dev server:** the owner runs `npm run dev` and tests at http://localhost:3000. Git is installed (`C:\Program Files\Git`). There is no remote and nothing is pushed.

## Commands

```bash
npm install      # install dependencies
npm run dev      # dev server at http://localhost:3000
npm run lint     # ESLint
npm run build    # production build + TypeScript check
npm test         # Vitest, all tests once
npx vitest run src/lib/arabic.test.ts   # a single test file
npx vitest run -t "buildCurriculum"     # tests whose name matches
```

Tests live next to the code as `src/**/*.test.ts` (config: `vitest.config.mts`, which maps the `@/` alias).

## Code layout

- `src/app/` — App Router routes. One folder per main section (`dashboard`, `curriculum`, `lab`, `exercises`, `troubleshooting`, `community`, `assistant`, `bac`).
- `src/lib/navigation.ts` — single source for main-nav labels, descriptions and the build phase of each section. The header, the home page cards and `SectionPlaceholder` all read from it.
- `src/lib/curriculum/` — curriculum model. `types.ts` mirrors the future Firestore collections. `draft-data.ts` holds the official 2026/2027 plan (see `docs/curriculum.md`) until it moves to Firestore. Pages must go through `getCurriculum()` / `getAxisBySlug()` in `index.ts`, never import `draft-data.ts` directly, so swapping to Firestore only touches `index.ts`. In the code, an "axis" (محور) corresponds to `curriculumUnits`. Axes carry a study `period` and `hours`. Lessons carry a `section` (sub-unit such as «السجلات»), their official `session` number and `hours`. The axis page groups lessons by section in order. A test checks that each unit's session hours sum to its official total, so keep `draft-data.ts` in sync with the plan. Optional fields (summary, prerequisites, difficulty) stay empty until reviewed content exists.
- `src/lib/curriculum/lesson-tabs.ts` — the 10 lesson tabs (id, label, placeholder). Tab ids double as URL fragments (`#math`), so renaming one breaks shared links. `LessonTabs` is the only client component on the lesson page. Panels are server-rendered and passed in as props. A tab with no content shows its placeholder. "Glossary" and "related" already show the data that exists (French term, previous/next lesson).
- `src/lib/circuit/` — the circuit lab model. It is pure TypeScript with no React, and fully unit-tested.
  - `catalog.ts`: every element's terminals in grid units, box in px, props and `simulation: "planned" | "dc" | "logic"` (which engine computes it). Change an element away from `"planned"` only when an engine really computes it, because the UI shows a "not simulated yet" badge otherwise.
  - `model.ts`: the circuit (components on grid points, plus axis-aligned wires between grid points), the pure edit operations and `editorReducer` with undo/redo. Connectivity comes from `computeNets`: points join through wires or by coinciding. Crossing wires do not connect. `normalizeWires` splits wires at T-junctions and at terminals. `routeWire` picks the L route that avoids component bodies, so a wire never silently shorts an element. When a component moves or rotates, its attached wire ends follow it.
  - `storage.ts`: the circuit is saved in `localStorage` (`kahraba.lab.circuit`) and validated on load. Props missing from a saved component (added to the catalog later) get their defaults, so adding a prop never wipes a student's circuit.
  - `units.ts`: SI prefix parse/format (`4.7k` ↔ 4700).
  - `simulate.ts`: the DC engine (MNA). Every grid point is a node. Wires, closed switches, ammeters and the wattmeter current coil are tiny resistances (`CONDUCTOR_RESISTANCE`), so every wire gets a current; the display treats them as ideal (0 V, 0 W). Isolated parts are tied to the reference at a single point (no leakage), so open circuits give exactly 0 A. Shorts across a source are refused. Shorted components and overloaded lamps produce warnings. Elements whose `simulation` isn't `"dc"` are rejected by name. Tests compare against hand calculations and Kirchhoff's current law.
  - Capacitor and inductor: `simulate(circuit, { state, dt })` does one backward-Euler step. The capacitor is a conductance C/dt with a current source; the inductor is dt/L with a current source. `DcState` carries capacitor voltages and inductor currents between steps. Without the second argument, `simulate` is the steady state (capacitor open, inductor a wire). In the editor, a DC circuit with a capacitor or inductor runs in time like logic circuits. `advanceTo` sub-steps at ≤ 1 ms (capped at 400 steps per tick). The display memo re-solves from the stored state with a negligible dt (1e-7), so it doesn't advance time. `AnalogChart` (in `LogicTimeline.tsx`) plots voltmeters/capacitors (V) and ammeters/inductors (A). In templates, rotate an element before connecting it (`reversed: true`): rotating after connecting moves its wires too, so the polarity doesn't change.
  - NE555 (`timer555`, tested in `timer555.test.ts`): a behavioral model of its internals, with no extra MNA unknowns. The internal divider is 5 kΩ VCC–CV plus 10 kΩ CV–GND. The comparators test TRIG < CV/2 and THR > CV. OUT connects through 1 Ω to VCC (Q = 1) or to GND (Q = 0). DIS connects through 1 Ω to GND when Q = 0. RST < 0.7 V resets. Priority is RST > TRIG > THR. Floating TRIG/THR/RST are treated as inactive, with a warning. The flip-flop state lives in `DcState.latch`; it is missing at power-on, which means Q = 0. `simulate` solves, re-evaluates the comparators and re-solves until the flip-flop is stable (8 tries). Without `transient`, an astable never settles, so it warns `timer-unstable`. `stepTransient(circuit, state, dt, bridge?, maxEvents?, observe?)` bisects for the instant any state changes (`stateChanged`: a 555 latch flip, or a switching mode that was known before the step: a thyristor firing, turning off at zero current, a diode starting to conduct). It steps to just before the change, then crosses it with a tiny step. The step that changes is solved entirely in the new state, so without this every event would take effect a full step early. `observe` receives every accepted sub-step; the editor uses it so the scope sees the jumps. Pin indices come from the catalog (`PIN`), so don't reorder the 555 terminals without checking `simulate.ts`.
  - Nonlinear elements live in `switching.ts` (tested in `diodes.test.ts` and `transistors.test.ts`). They use ideal piecewise-linear models with modes. Each kind has a `Handler` in `SWITCHING` with `initial`, `stamp`, `joins` (island unions), `next` (the mode to switch to, plus how badly the current mode is violated) and `result`. To add a nonlinear element, add a handler there rather than special-casing `simulate.ts`.
    - Diode / LED / Zener:
      - **on:** the `threshold` voltage plus 1 mΩ (`ON_RESISTANCE`).
      - **off:** open.
      - **breakdown (Zener only):** Vz in reverse.
      - LED brightness = I / `ratedCurrent`; over 110 % warns `led-overload`. A diode over `maxCurrent` warns `diode-overload`. An "on" diode with zero current (isolated branch) is reported as off.
    - NPN / Darlington (B, C, E), with Darlington using β = β1·β2 and VBE = 2·vbe:
      - **off:** open.
      - **active:** VBE source plus IC = β·IB as a VCCS (`Stamp.vccs`, a non-symmetric matrix).
      - **saturated:** VBE plus a VCEsat source.
      - Switching between them: active → saturated when VCE < VCEsat; saturated → active when IC > β·IB.
    - N-MOSFET (G, D, S): on (RDSon) when VGS > Vth. The gate draws no current.
    - Relay: the coil is a resistor. The contact (13–14) closes at ≥ 75 % of the rated coil current and opens below 25 %. That hysteresis is real memory, carried in `DcState.modes`; for every other element the carried mode is only a first guess.
    - Thyristor (A, K, G): the gate is a 100 Ω resistor G–K. Off → on when VAK > VT and IG ≥ IGT. On (VT source) until the current drops below IH. That latch is real memory, carried in `DcState.modes`.
    - Triac (A1, A2, G): the gate is referenced to A1 and fires in either polarity. Its modes are `on` (A2 → A1) and `on-reverse`.
    - Optotriac (A, K, A1, A2): combined modes `led/triac` (`OptoMode`). The LED (1.2 V) fires the triac while IF ≥ IFT. `MODE_LABELS` only covers the base modes.
    - `solveAll` solves, then flips the single most violating element and repeats. Flipping one at a time avoids cycles. The 555 latch loop calls `solveAll`. Not settling warns `diode-unstable`.
    - A floating base or gate warns `control-floating`.
    - Tests: a hand-calculated result can differ by about 1 µA because every wire has 1e-4 Ω, so use 5 digits, not 6.
    - In the lab:
      - Every handler result carries a `reading` with the Arabic state (`MODE_LABELS`), shown as the badge under the element. The LED has no badge; it glows red from `brightness`.
      - `PlacedComponent` passes a computed `energized` prop to the relay symbol, which draws the contact closed. It's not a saved prop.
      - `Measurements` in `PropertiesPanel` shows IB, IC, β·IB, VBE and VCE (transistor), VGS, Vth, ID and VDS (MOSFET), and the coil current and pull-in current (relay), each with a hint sentence.
      - The status bar adds `SWITCHING_NOTE` whenever the circuit has one of these elements.
    - Electronics templates use `switchStages` in `templates/index.ts` (a switch K, RB, the transistor at (bx, 10) and a lamp in the collector, with rails at y = 1 and 14). The Darlington saturates at VCE ≈ 0.9 V, so its lamp is a little dimmer, and the explanation says so.
  - AC (tested in `ac.test.ts`):
    - **Source:** `ac_source` gives u(t) = U√2·sin(2πft), where U is the RMS value and the first terminal is the + reference. `three_phase_source` (L1, L2, L3, N) gives three such voltages Lk–N lagging 0°, 120° and 240° (direct order). Voltage sources are «branches» in `simulate` (one per DC or AC source, three per three-phase source), each with an MNA current unknown; `isAc` covers both AC kinds. Simulated time lives in `DcState.time`; each `simulate` step ends at `time + dt`. Without `transient`, the source is 0 V.
    - **Meters and lamp:** with an AC source, each voltmeter/ammeter accumulates over one period of that source (`DcState.meters`) and reads the average («DC …», `ac` prop false) or the RMS value («AC …», `ac` true). Before the first full period it shows the partial value. A lamp's brightness and overload use its average power over the period, so it doesn't flicker or warn at the peaks. Accumulation uses the trapezoid rule (`MeterAccumulator.last`): with end-of-step values only, a waveform cut by a thyristor (a jump from 0 to its peak) loses half a step of energy at each jump, about 1 % of Ueff at T/200.
    - **Oscilloscope:** channels are Y1/Y2 relative to ⏚, ideal and isolated. An unconnected channel is null.
    - **Editor:**
      - `isDynamic` includes the AC sources and `oscilloscope`. `maxStep` is ≤ T/200, or ≤ T/1000 when the circuit has a capacitor or inductor. Backward Euler shifts the phase: cos φ is 0.8 % off at T/200 and 0.15 % off at T/1000. The trapezoidal rule was rejected for general C and L because it rings without damping on a capacitor tied straight across a line.
      - Starting a run with an AC source sets the time scale to 1/f, so one period takes one second. The analog window is 4 periods.
      - `advanceTo` records a `ScopeSample` at every sub-step, not every tick. `OscilloscopePanel` (`Oscilloscope.tsx`) shows 2 periods with an auto V/div and computes Umax/Umin/Umoy/Ueff over the last full period by trapezoid integration. Counting samples would add one edge sample and give a sine a non-zero average.
    - **Templates:** the rectifiers use `IDEAL_DIODE` and `graetzBridge` in `templates/index.ts`.
  - Transformer (tested in `transformer.test.ts`), using the Kapp model:
    - **Structure:** an internal node X (`internal:<id>`). The ideal secondary is X–S2 with u = m·u1, solved with an extra MNA unknown per transformer (`xfColumn`), and the primary absorbs i1 = −m·j. Rs + Ls run from X to S1. Rf ∥ Lm sit across P1–P2.
    - **Props:** `ratio`, `rs`, `xs`, `rf` and `xm`, with Xs and Xm in Ω at the AC source frequency (50 Hz if there's none). Defaults: m 0.1, 0.2 Ω, 0.3 Ω, 20 kΩ, 10 kΩ (P10 ≈ 2.6 W, I10 ≈ 26 mA).
    - **Integration:** Ls and Lm use the trapezoidal rule, with state in `DcState.transformers`. Backward Euler would add a fake loss in the large Lm, about 8 % of P10.
    - **Inrush:** the DC offset of the magnetizing current at power-on is removed at the end of each full period, standing in for inrush damping.
    - **Without `transient`:** no coupling (m = 0) and Lm open. Without an AC source, it warns `transformer-dc`.
    - **Result:** `transformer` = U1, I1, U2, I2 (RMS) and P1, P2 (average) over the last period. The badge shows «U2 = …», and the panel shows U2/U1 and η.
  - Wattmeter on AC: `wattmeter` = P (average of u·i), S = U·I (RMS) and cos φ = P/S. The badge shows «P = …». After a full period it also has `phi` (how far i lags u, in degrees, from the phasors of its u and i) and `q` = U·I·sin φ (positive when inductive, tested in `ac.test.ts`). The panel says that in the two-wattmeter method this φ is not the load's angle.
  - Fresnel phasors (tested in `ac.test.ts` and `templates.test.ts`): `accumulate` also integrates x·sin(ωt) and x·cos(ωt) (trapezoid) over the period of the first AC source, giving `Phasor` = { rms, phase } with x ≈ rms·√2·sin(ωt + phase). The phase reference is time zero, i.e. the first AC source (v1 of a three-phase source). Voltmeters and ammeters expose it as `ComponentResult.phasor`, only after a full period. `FresnelPanel` (`Fresnel.tsx`) draws them at t = 0 (voltages solid, currents dashed, each with its own scale), skips quantities under 0.1 % of the largest of their kind (their phase is noise), and shows phases relative to a reference the student picks. A meter's phasor follows its polarity, so in templates orient ammeters in the direction the lesson writes the current (`AN` in `starLoad` is `reversed`).
  - Transformer templates use `transformerBench` (G, W1, A1, V1, TR at (25, 4), then the secondary: open, short or load with A2, W2, V2, K and RL). Every meter is in AC mode, and the wattmeter voltage coils are wired upstream of the current coil.
  - Gate-pulse generator (`gate_driver`, G and K): a Norton source of 5 V through 100 Ω (`GATE_PULSE_VOLTAGE`, `GATE_DRIVER_RESISTANCE`, which gives IG = 25 mA into a 100 Ω gate). It pulses while the phase of the first AC source at the end of the step is within [α, α + width), plus α + 180° when `both`. With no AC source, or without `transient`, it never pulses. Its badge shows «α = …°» and ⚡ during a pulse. Thyristors only fire when forward-biased, so one `both` driver can serve both thyristors of a mixed bridge.
  - Thyristor and triac templates use `IDEAL_THYRISTOR` (VT 0, IH 1e-6). Their tests use `stepTransient`, like the lab; plain `simulate` steps are about 1 % off at T/200.
  - Three-phase templates use `threePhaseSource` (at (2, 6): L1 (5,3), L2 (5,5), L3 (5,7), N (5,9)), `lineAmmeters` and `starLoad`. Lines are horizontal rails, and loads hang from vertical drops that cross the other rails without connecting (no junction dot), as in the textbook diagrams. The power templates use `powerBench` instead: L2 and L3 step down after the source to rails at y = 9 and y = 15 so a wattmeter's voltage terminals (two rows below it) fit between rails. Their tests step at T/1000 (inductors), like the editor.
- Don't run `prettier` on project files: the project has no Prettier config, and it rewrites whole files in a different style.
  - NE555 in the editor: `isDynamic` (capacitor, inductor, timer555) makes a DC circuit run in time, and `advanceTo` steps with `stepTransient`. `AnalogChart` plots each timer's OUT as «U1 OUT». `TimerInternals.tsx` shows the comparators (with the compared voltages, from `TimerInternals.voltages`), RST, Q, OUT and DIS in the right-hand aside while running. When a 555 is present, the status bar appends `TIMER_NOTE` (the ideal assumptions). Chart samples are taken once per 50 ms tick, so fast edges look slanted. A quick push-button click can start and end between two ticks, so `release` keeps the button pressed (`pendingRelease`) until simulated time has advanced past the press (`pressedAt`). Otherwise a short press would never trigger the monostable.
  - NE555 templates (`timerSkeleton` in `templates/index.ts`): the 555 sits at (26, 9), rails are y = 1 / 19, there is 10 nF on CV and a 12 V / 1.2 W lamp on OUT (100 mA, under the 555's 200 mA). Some wires cross without connecting (RST over OUT, the TRIG/THR node over DIS), which the layout can't avoid. `templates.test.ts` checks frequency, tH/tL, the 4–8 V swing, the monostable pulse (1.1 RC) and that holding the button keeps OUT high.
  - `counting-timer-ne555` (session 13) doesn't use `timerSkeleton`. It has a 555 at 5 V driving `counter4`. An AND gate detects N = 5 (Q0 · Q2) and lights FIN. A reversed NOT gate drives RST, which stops the clock, so N holds at 5. RAZ (the counter's R) restarts. Its tests run 8–14 simulated seconds, so they carry a 30 s timeout.
  - `computeNets` is cached per circuit object (WeakMap), and so is the `mixed.ts` partition. That's safe only because circuits are never mutated after they're built. Keep it that way.
  - `logic.ts`: the logic engine. It uses three values (0, 1, `"X"` = unknown or floating) and zero-delay gates, iterated to a fixed point. `simulateLogic(circuit, state, time)` takes `LogicState` = `{ outputs` (gate outputs by output point) `, memory` (per component id: Q, last clock level, counter value, register bits) `}`, so gate-built latches keep their memory. After each settle, edge-triggered elements (D, T, JK, RSH, counter, shift register; rising edge) sample their inputs together and update, then the engine settles again. This repeats until nothing changes, which is what makes ripple counters work. The RS box is level-sensitive. Flip-flops, counters and registers start at 0 (power-on reset assumption); gate-built latches start at X. The clock is a square wave starting at 0, `clockValue(f, t)`. Conflicting outputs on one net are an error. A non-converging loop, S=R=1 and floating inputs are warnings. The sequential behaviour is tested in `sequential.test.ts`.
  - `run.ts`: `runCircuit` picks the engine. Any `planned` element blocks the run. A circuit with both logic and DC elements (ground doesn't count, see `isMixedCircuit`) runs `simulateMixed` with `engine: "mixed"`.
  - Mixed circuits in the editor:
    - `dc` and `logic` come from `MixedOk.dc` / `.logic`, so electron flow, the NE555 panel, wire colors and the timing diagram all reuse the single-engine code.
    - Mixed circuits always run in time. `advanceTo` steps `simulateMixed` with dt ≤ 1 ms and ≤ a quarter period of the fastest logic clock.
    - Only wires on nets touching a logic element are colored by value (`logicWires`). The timing diagram and the analog chart can show together. The status note adds `MIXED_NOTE` (the bridge assumptions).
  - `mixed.ts` (tested in `mixed.test.ts`): `simulateMixed(circuit, state, time, dt?)` runs both engines and bridges them at every net that has both a DC terminal and a logic pin (`bridgePoints`).
    - Logic output → DC: a Norton source of 5 V or 0 V through 1 Ω to the reference (`Bridge.drives` in `simulate`, also passed through `stepTransient`). X drives nothing. Over 20 mA warns `bridge-overload`.
    - DC → logic input, on a net with no logic output: TTL levels (`readLevel`: ≤ 0.8 V → 0, ≥ 2 V → 1, else X), fed as `ExternalDriver`s to `simulateLogic`. A net not tied to the reference (`SimulationOk.floatingAt`) reads X with `bridge-floating`; over 5.5 V warns `bridge-overvoltage`.
    - Each step iterates logic → DC → read levels until the levels repeat (10 tries, else `logic-unstable`). Both engines always restart from the step's start state, so edges are judged once. `MixedState.levels` keeps the last levels as the next guess.
    - The common ground is the DC reference. `logicPins` (in `logic.ts`) lists each logic element's input and output points. Note that an X in the 0.8–2 V band on a clock input is not a rising edge (X → 1 doesn't count), so slow RC signals can lose edges.
  - Placing or moving a component onto a wire removes the wire segment under it (`absorbWiresUnder`). Wires drawn with `addWire` are never absorbed, so students can still draw a deliberate short. In the editor (not in templates), `snapOntoWire` places a two-terminal element dropped across a wire where its terminals land on it: it rotates it onto a perpendicular wire or shifts it one row (the DC source body is taller than one row). On move this only applies to an element with no wires attached. Clicking a component or picking one from the palette switches from wire mode to select mode; wires can still be drawn from terminals in both modes.
- `src/components/lab/` — the editor UI. `CircuitEditor` holds the SVG canvas (pan/zoom, pointer events) and keyboard shortcuts. `symbols.tsx` has the IEC symbols, drawn in px around the component origin with `currentColor` and `var(--lab-body)` fill. `Palette` and `PropertiesPanel` are the side panels. The canvas is `dir="ltr"`; the rest of the page stays RTL.
- `src/components/lab/CurrentFlow.tsx` — the electron dots (stroke-dashoffset advanced by a `requestAnimationFrame` loop that accumulates offset += v·dt, so speed changes don't make the dots jump; disabled under prefers-reduced-motion) move opposite to conventional current. Red arrows show the conventional direction. Speed = scale × |I|, where the scale (px/s per A) is frozen when current first appears after Run, so speed stays proportional to current as values change. While running, clicking a switch toggles it and holding a push button presses it (transient `held` state, not saved in history).
- While running a logic circuit, clicking a logic input toggles it, and wires are colored by value (green = 1, gray = 0, dashed = ?). Simulated time advances on a 50 ms ticker × the time-speed slider. `advanceTo` sub-steps at a quarter period of the fastest clock so no edge is skipped (capped at 400 steps per tick). Pause and «step» (jump to the next clock edge) are in `LogicControls`. `TimingDiagram` (`LogicTimeline.tsx`) plots clocks, logic inputs and indicators over a window of 8 periods of the slowest clock (10 s without a clock). To watch a flip-flop output in the diagram, connect an indicator to it.
- **Circuit templates** (owner decision 2026-10-23), in `src/lib/circuit/templates/`. Each template is a `Circuit` built with `buildCircuit` (the same edit operations as the editor, so connectivity is always right), plus a title, summary, explanation paragraphs, «جرّب بنفسك» suggestions, `lessonSlugs` and `status` (all `draft`: the explanations are assistant-written and need teacher review, and the UI says so). `templates.test.ts` checks that every template runs on its engine with no errors, floating inputs or shorted parts, that it round-trips through storage, that its lesson slugs exist, and that the key templates behave as their explanation claims. Keep those tests green when adding templates. Later the templates move to Firestore as JSON.
  - Lab: a «القوالب» tab in the palette, and `/lab?template=<slug>` from lesson pages. Opening a template dispatches an undoable `replace` (Ctrl+Z restores the student's circuit) with a deep copy, and shows `TemplateInfo`. The active template is remembered in `localStorage` (`kahraba.lab.template`). The `?template=` param is stripped only in the persistence effect, because React dev mode runs the mount effect twice.
  - Lesson page: the «المخطط التفاعلي» tab lists the lesson's templates with a static `CircuitPreview` (server-safe) and an «افتح في المختبر» link. Axis pages badge lessons that have a circuit.
- `src/components/BidiText.tsx` wraps Latin/math runs inside Arabic text in `<bdi dir="ltr">` so expressions like «T = 1» don't render reversed. Use it for any Arabic text that embeds formulas or Latin symbols. The splitting is in `src/lib/bidi.ts` (tested). A closing parenthesis whose opening one is in the Arabic part stays outside the formula, so «(حوالي 1.1 s)» renders correctly. Greek letters, √, °, ′, ², ³, ≠ and _ are part of a formula («x = X √2 sin(ωt + φ)», «I_N ≠ 0»). Symbols like ⅓ are not matched, so write 1/3 in template text.
- Next lab steps: finish the NE555 (editor stage, then templates for lessons 5, 6, 14), then diodes/transistors/AC, then mixed logic + electrical circuits.
- `ProvisionalNotice` must stay visible while `version.provisional` is true.
- `src/app/globals.css` — Tailwind v4 `@theme` color tokens (`navy`, `electric`, `surface`, `line`, `ink`, `muted`, `warn`, `ok`) and the Arabic font variable. Use these tokens, not raw hex colors.
- Use logical Tailwind utilities (`ms-`/`me-`/`ps-`/`pe-`, `start`/`end`) so layouts stay correct in RTL.

## Gotchas

- Next.js here is 16.x with Cache Components and Partial Prefetching on. APIs may differ from older versions: see `AGENTS.md` and check `node_modules/next/dist/docs/` before using an unfamiliar API.
- Next 16 instant-navigation validation flags any `await params` outside `<Suspense>` (the warning shows in the dev server log and the browser console). Dynamic pages therefore stay synchronous and pass `props.params` to an async child wrapped in `<Suspense>` with a small Arabic fallback, as the curriculum axis and lesson pages do. `generateStaticParams` and `generateMetadata` may still await params directly. See `node_modules/next/dist/docs/01-app/02-guides/instant-navigation.md`.
- `notFound()` inside `<Suspense>` runs after streaming starts, so the status stays 200 (soft 404). `src/proxy.ts` therefore rejects unknown `/curriculum/<axis>[/<lesson>]` URLs with a real 404 before rendering, via `isUnknownCurriculumPath`. When curriculum data moves to Firestore, keep that check fast (no full content fetch in Proxy). `dynamicParams = false` is not available with Cache Components.
- The dev server can keep serving a stale CSS chunk after edits to `globals.css`, even across restarts, because of its persistent cache. Stop it, delete `.next/`, and restart.
- Windows paths over 260 characters (deep `node_modules`): `git worktree remove` can fail with "Filename too long". Delete the folder with `cmd /c rmdir /s /q "\\?\<absolute path>"`, then `git worktree prune`. Worktrees of side sessions live in `.claude/worktrees/`, which git and ESLint ignore.
- Windows PowerShell 5.1 `Set-Content -Encoding utf8` writes a BOM. A BOM in `package.json` breaks the Turbopack/Tailwind build, and the error persists until `.next/` is deleted.

## Planned stack (spec §3)

- Next.js (App Router) + React + TypeScript, Tailwind CSS, shadcn/ui, KaTeX or MathJax for equations, SVG/Canvas for circuit drawings.
- Firebase: Auth, Firestore, Storage, Cloud Functions. AI provider calls go through a separate secure backend; never from the browser.
- Simulation logic in TypeScript in the browser (no C++).

## Architecture constraints that span the whole codebase

- **Owner decisions override the spec.** `docs/decisions.md` records them. Read it before relying on a spec section.
- **Keep these subsystems separate** (§2): lesson content, circuit simulation engine, Bac factory videos, exercise and grading system, AI assistant, community.
- **Simulation vs. video** (decision 2026-10-18): simple circuits and small exercises get a real, free-form interactive simulation. Students can change and control the circuit however they want, with results computed from the model. Factories and automated systems from Bac subjects are shown as **videos** of the studied factory running, not as an interactive simulation. Don't build a factory simulation engine unless the owner reverses this.
- **Simulations must be computed, not animated** (§8). Ideal-model assumptions and unsupported elements must be shown to the user. Start with a small, verifiable educational circuit engine. Adopt a third-party engine only after a license check. Label videos as explanatory videos, never as "interactive simulation".
- **Curriculum is data, not code** (§7, §15). The hierarchy is year → axis → unit → lesson → experiment → applications, versioned via `curriculumVersions`. Admins edit everything (axes, lessons, exercises, simulations, factory videos, puzzles, AI sources) from the admin panel without code changes. Content states: draft, in review, published, archived.
- **Security is enforced server-side** (§15, §19). Roles are student, community moderator, content editor/teacher and platform admin. They are checked in Firestore/Storage rules and backend functions, never by hiding UI or trusting client-sent uid/role. No public read/write rules. Log admin actions to `adminAuditLogs`. Large files go in Storage, with references in Firestore.
- **Firestore collections** (§18): users, curriculumVersions, curriculumUnits, lessons, simulations, exercises, exerciseAttempts, solutionSteps, examPapers, examAttempts, studentProgress, posts, comments, votes, reports, notifications, aiKnowledgeSources, announcements, adminAuditLogs. Every lesson stores its curriculum version id. Seed/demo data must be clearly distinguishable from approved content.
- **Provenance labels matter**: official vs. platform-made solutions; student vs. teacher vs. AI answers in the community. AI answers cite approved sources and must say when no source is found. The AI provider must be swappable or disableable via config.
- **Low-bandwidth first** (§17): lazy-load simulation engines (never on the home page). Lessons must be readable without running simulations. Keep a PWA path open.

## Content and UX rules

- Arabic UI with full RTL. Keep common French technical terms (GRAFCET, GEMMA, Capteur, Moteur asynchrone…) with an Arabic translation available.
- Don't present invented content as the official curriculum.
- No page that looks finished but has no working functionality.
- Grading accepts mathematically equivalent answers with units and rounding, and explains why an answer is wrong.

## Delivery

Build in the phases from §20 (foundation → circuit lab → Bac factory videos → troubleshooting puzzles → community → AI assistant → Bac exam room). Don't start a new phase while the current one's core features are broken. §21 lists the acceptance scenarios. Tests are expected for calculations, access permissions and APIs. Never claim a feature works without running it.

## Working with the owner

The owner is a beginner developer and writes in Arabic. Reply in Arabic, explain decisions simply, propose a plan and wait for approval before large changes, and keep each task small enough to finish and test in one session.
