import { CLASSIC_5X3_SPEC } from '@gaming/slot-engine'

export interface SaveData {
  credits: number
  betPerLine: number
  lastWin: number
}

export const SAVE_KEY = 'gaming.slot.save.v1'
export const DEFAULT_SAVE: SaveData = {
  credits: 10000,
  betPerLine: 5,
  lastWin: 0,
}

// used when localStorage is missing or throws (private mode, quota, SSR)
let memorySave: SaveData | null = null

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const isAmount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0

export function parseSave(
  raw: string | null,
  allowedBets = CLASSIC_5X3_SPEC.allowedBetsPerLine,
): SaveData {
  if (!raw) return { ...DEFAULT_SAVE }
  try {
    const data = JSON.parse(raw) as Partial<SaveData> | null
    if (
      data &&
      isAmount(data.credits) &&
      isAmount(data.lastWin) &&
      typeof data.betPerLine === 'number' &&
      allowedBets.includes(data.betPerLine)
    ) {
      return {
        credits: data.credits,
        betPerLine: data.betPerLine,
        lastWin: data.lastWin,
      }
    }
  } catch {
    // corrupt JSON falls through to the default
  }
  return { ...DEFAULT_SAVE }
}

export function loadSave(): SaveData {
  const store = storage()
  if (!store) return memorySave ? { ...memorySave } : { ...DEFAULT_SAVE }
  try {
    return parseSave(store.getItem(SAVE_KEY))
  } catch {
    return memorySave ? { ...memorySave } : { ...DEFAULT_SAVE }
  }
}

export function persistSave(data: SaveData): void {
  memorySave = { ...data }
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(data))
  } catch {
    // keep the in-memory copy
  }
}

export function resetSave(current: SaveData): SaveData {
  const next = { ...DEFAULT_SAVE, betPerLine: current.betPerLine }
  persistSave(next)
  return next
}
