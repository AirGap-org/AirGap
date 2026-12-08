import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, unknown>()

vi.stubGlobal('useStorage', () => ({
  getItem: async (key: string) => store.get(key) ?? null,
  setItem: async (key: string, value: unknown) => {
    store.set(key, value)
  },
  removeItem: async (key: string) => {
    store.delete(key)
  },
}))

const { checkRateLimit, consumeRateLimitAttempt, enforceRateLimit, resetRateLimit } =
  await import('#server/utils/rateLimit')

describe('rate-limit', () => {
  beforeEach(() => {
    store.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('verrouille après le quota et expose le délai de réessai', async () => {
    const first = await consumeRateLimitAttempt('test', 'user', 2, 1)
    expect(first.allowed).toBe(true)
    expect(first.remaining).toBe(1)

    const second = await consumeRateLimitAttempt('test', 'user', 2, 1)
    expect(second.allowed).toBe(false)
    expect(second.retryAfterSec).toBe(60)

    const blocked = await checkRateLimit('test', 'user')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSec).toBe(60)
  })

  it('autorise de nouveau après le lockout', async () => {
    await consumeRateLimitAttempt('test', 'user', 1, 1)
    expect((await checkRateLimit('test', 'user')).allowed).toBe(false)

    vi.advanceTimersByTime(61_000)

    expect((await checkRateLimit('test', 'user')).allowed).toBe(true)
    const next = await consumeRateLimitAttempt('test', 'user', 1, 1)
    expect(next.allowed).toBe(false)
  })

  it('respecte le lockout personnalisé du scope', async () => {
    const result = await consumeRateLimitAttempt('ai-predict', 'user', 1, 2)
    expect(result.allowed).toBe(false)
    expect(result.retryAfterSec).toBe(120)
  })

  it('enforceRateLimit renvoie une erreur 429', async () => {
    await expect(enforceRateLimit('test', 'user', 1)).rejects.toMatchObject({
      statusCode: 429,
      message: expect.stringContaining('Trop de tentatives'),
    })
  })

  it('resetRateLimit efface le compteur', async () => {
    await consumeRateLimitAttempt('test', 'user', 1, 15)
    await resetRateLimit('test', 'user')
    expect((await checkRateLimit('test', 'user')).allowed).toBe(true)
  })
})
