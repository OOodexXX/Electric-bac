import type { ComponentKind } from "../catalog";
import { addComponent, addWire, emptyCircuit, rotateComponent, setProp, type Circuit, type PropValue } from "../model";

// أداة بسيطة لكتابة القوالب: تستعمل عمليات المحرر نفسها، فتكون الأسلاك والاتصالات صحيحة دائمًا.

type Options = { label?: string; props?: Record<string, PropValue>; vertical?: boolean };

export function buildCircuit(draw: (b: Builder) => void): Circuit {
  const b = new Builder();
  draw(b);
  return b.circuit;
}

export class Builder {
  circuit: Circuit = emptyCircuit();

  add(kind: ComponentKind, x: number, y: number, options: Options = {}): string {
    this.circuit = addComponent(this.circuit, kind, { x, y });
    const id = this.circuit.components[this.circuit.components.length - 1].id;
    if (options.vertical) this.circuit = rotateComponent(this.circuit, id);
    for (const [k, v] of Object.entries(options.props ?? {})) this.circuit = setProp(this.circuit, id, k, v);
    if (options.label) {
      const label = options.label;
      this.circuit = {
        ...this.circuit,
        components: this.circuit.components.map((c) => (c.id === id ? { ...c, label } : c)),
      };
    }
    return id;
  }

  // سلك يمر بالنقاط بالترتيب: wire([x1,y1], [x2,y2], ...).
  wire(...points: [number, number][]) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      this.circuit = addWire(this.circuit, { x: ax, y: ay }, { x: bx, y: by });
    }
  }
}
