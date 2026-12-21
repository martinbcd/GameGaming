import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SAVE,
  SAVE_KEY,
  loadSave,
  parseSave,
  persistSave,
  resetSave,
} from './save'

function fakeStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('save', () => {
  it('falls back to defaults on corrupt or invalid data', () => {
    expect(parseSave('{not json')).toEqual(DEFAULT_SAVE)
    expect(
      parseSave(JSON.stringify({ credits: -5, betPerLine: 5, lastWin: 0 })),
    ).toEqual(DEFAULT_SAVE)
    expect(
      parseSave(JSON.stringify({ credits: 10.5, betPerLine: 5, lastWin: 0 })),
    ).toEqual(DEFAULT_SAVE)
    expect(
      parseSave(JSON.stringify({ credits: 100, betPerLine: 3, lastWin: 0 })),
    ).toEqual(DEFAULT_SAVE)
    expect(parseSave('null')).toEqual(DEFAULT_SAVE)
  })

  it('round-trips through localStorage', () => {
    const store = fakeStorage()
    vi.stubGlobal('window', { localStorage: store })
    const save = { credits: 1234, betPerLine: 25, lastWin: 50 }
    persistSave(save)
    expect(JSON.parse(store.getItem(SAVE_KEY) ?? '')).toEqual(save)
    expect(loadSave()).toEqual(save)
  })

  it('resets credits but keeps the bet', () => {
    vi.stubGlobal('window', { localStorage: fakeStorage() })
    expect(resetSave({ credits: 3, betPerLine: 10, lastWin: 7 })).toEqual({
      credits: 10000,
      betPerLine: 10,
      lastWin: 0,
    })
    expect(loadSave().credits).toBe(10000)
  })

  it('keeps working in memory when localStorage throws', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('blocked')
      },
    })
    persistSave({ credits: 42, betPerLine: 1, lastWin: 0 })
    expect(loadSave()).toEqual({ credits: 42, betPerLine: 1, lastWin: 0 })
  })
})
