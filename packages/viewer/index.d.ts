import type { Model } from '@areabranca/arqon'

export interface Viewer {
  show(model: Model): void
  setMode(mode: 'plan' | '3d'): void
  fit(): void
  dispose(): void
}
export declare function createViewer(
  host: HTMLElement,
  model: Model,
  options?: { mode?: 'plan' | '3d'; onPick?: (key: string | null) => void },
): Viewer
