import { defineCatalog, type Spec } from "@json-render/core";
import { defineRegistry } from "@json-render/react";
import { schema } from "@json-render/react/schema";
import type { Button, Extension } from "@kasetka/sdk";
import type { Installed } from "./Host";

type Binding = { action: string; params?: Record<string, unknown> };

/** Widgets by name; the first extension to claim a name wins (built-ins install first). */
export function collectWidgets(installed: ReadonlyArray<Installed>) {
  const widgets: Record<string, NonNullable<Extension["widgets"]>[string]> = {};
  for (const { extension } of installed) {
    for (const [name, w] of Object.entries(extension.widgets ?? {})) if (!(name in widgets)) widgets[name] = w;
  }
  return widgets;
}

/** Every action under "<id>/<name>", plus the bare "<name>" for the first extension that defines it. */
export function collectActions(installed: ReadonlyArray<Installed>) {
  const actions: Record<string, { params: unknown; description: string }> = {};
  for (const { extension } of installed) {
    for (const [name, a] of Object.entries(extension.actions ?? {})) {
      actions[`${extension.id}/${name}`] = { params: a.params, description: a.description };
      if (!(name in actions)) actions[name] = { params: a.params, description: a.description };
    }
  }
  return actions;
}

/** Adds extensions' default bindings to the screen root, for buttons the spec leaves free. */
export function applyBindings(spec: Spec, installed: ReadonlyArray<Installed>): Spec {
  const root = spec.elements[spec.root];
  if (!root) return spec;
  const on = { ...((root as { on?: Record<string, Binding> }).on ?? {}) };
  for (const { extension } of installed) {
    for (const [button, binding] of Object.entries(extension.bindings ?? {}) as [Button, Binding][]) {
      if (!(button in on)) on[button] = { action: binding.action, params: binding.params ?? {} };
    }
  }
  return { ...spec, elements: { ...spec.elements, [spec.root]: { ...root, on } } } as Spec;
}

/** The screen spec named `name` from the first extension that contributes one. */
export function findScreen(installed: ReadonlyArray<Installed>, name: string): Spec | null {
  for (const { extension } of installed) {
    const screen = extension.screens?.[name];
    if (screen) return screen as Spec;
  }
  return null;
}

/** json-render catalog + registry built from what the installed extensions contribute. */
export function buildUi(installed: ReadonlyArray<Installed>, runAction: (name: string, params: unknown) => Promise<void>) {
  const widgets = collectWidgets(installed);
  const actions = collectActions(installed);
  const catalog = defineCatalog(schema, {
    components: Object.fromEntries(Object.entries(widgets).map(([n, w]) => [n, w.definition])),
    actions: Object.fromEntries(Object.entries(actions).map(([n, a]) => [n, a])),
  } as never);
  const { registry, handlers } = defineRegistry(catalog, {
    components: Object.fromEntries(Object.entries(widgets).map(([n, w]) => [n, w.component])),
    actions: Object.fromEntries(Object.keys(actions).map((n) => [n, (params: unknown) => runAction(n, params)])),
  } as never);
  return { catalog, registry, handlers };
}
