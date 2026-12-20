/** Data a jar star needs: which paper it is made of and a 0–100 size nudge. */
export interface JarStarData {
  paper: number
  size: number
}

/** One star living in the 3D jar. `state` tracks where it is: waiting, in the jar, flying, held at the reading spot, or gone. */
export interface JarStar {
  data: JarStarData
  state: 'pending' | 'jar' | 'flying' | 'held' | 'gone'
}

export interface JarScene {
  stars: JarStar[]
  /** A star that drops into the jar after `delay` ms (no delay = immediately). */
  addStar(data: JarStarData, options?: { delay?: number; seed?: number }): JarStar
  /** Lifts a star out to the reading spot; resolves when it hovers there. */
  flyOut(star: JarStar): Promise<void>
  /** Brings a held star back over the jar mouth and lets it fall in. */
  returnToJar(star: JarStar, seed?: number): Promise<void>
  /** A new star that grows at the reading spot (folding a fresh one). */
  spawnHeld(data: JarStarData): Promise<JarStar>
  shake(): Promise<void>
  /** The jar star under a screen position, if any. */
  pick(clientX: number, clientY: number): JarStar | null
  setHover(star: JarStar | null): void
  resize(): void
  /** Sets star size from the total star count (call before adding stars). */
  setCrowd(count: number): number
  setMotion(on: boolean): void
  /** Places every pending star at once and settles the pile without animation. */
  settle(steps?: number): void
  /** Shrinks a star away and removes it. */
  dismiss(star: JarStar): Promise<void>
  /** Starts or stops the render loop (stopped while the tab is hidden). */
  setActive(on: boolean): void
  dispose(): void
}

export function createJarScene(canvas: HTMLCanvasElement, options?: { motion?: boolean }): JarScene
