// Documento mínimo para probar el armado de pantallas sin navegador
class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attrs = {};
    this.style = {};
    this.className = '';
    this.textContent = '';
    this.hidden = false;
  }

  append(...nodes) { this.children.push(...nodes); }

  setAttribute(name, value) { this.attrs[name] = String(value); }

  // Todos los descendientes (y este nodo) con esa etiqueta
  all(tag) {
    return [...(this.tag === tag ? [this] : []), ...this.children.flatMap((c) => c.all(tag))];
  }
}

export const fakeDoc = { createElement: (tag) => new FakeNode(tag) };
