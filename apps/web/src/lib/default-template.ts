/**
 * Which template the batch form opens on, and the order it lists them in. First a kind this browser's worker already
 * passed the practice quiz for (so the batch link opens straight on a task), then the kind config names
 * (peminta.templat_lalai), then the first template.
 */
export interface TemplateChoice {
  id: string;
  kind: string;
}

export function defaultTemplateId(templates: readonly TemplateChoice[], practised: readonly string[], defaultKind: string | undefined): string {
  const passed = templates.find((x) => practised.includes(x.kind));
  const configured = templates.find((x) => x.kind === defaultKind);
  return (passed ?? configured ?? templates[0])?.id ?? "";
}

/** The chosen default first; the rest keep their order. */
export function templatesDefaultFirst<T extends TemplateChoice>(templates: readonly T[], defaultId: string): T[] {
  const first = templates.filter((x) => x.id === defaultId);
  return [...first, ...templates.filter((x) => x.id !== defaultId)];
}
