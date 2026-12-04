export function speakerIdAt(_x: number, _y: number): string | null {
  return null
}

export function createDropTargetMemory(_now: () => number = Date.now, _ttlMs = 15000) {
  return {
    remember: (_id: string | null) => {},
    take: (): string | null => null,
  }
}
