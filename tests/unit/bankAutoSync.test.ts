import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Tâche planifiée `bank:sync` : le service et le flag sont remplacés pour
 * vérifier le contrat de la tâche sans base ni réseau.
 */
const state = vi.hoisted(() => ({ enabled: true }))
const syncAllBankConnections = vi.hoisted(() => vi.fn())

vi.mock('#server/utils/bankFeature', () => ({
    isBankSyncEnabled: () => state.enabled,
    getBankApiBaseUrl: () => 'https://api.example.test'
}))

vi.mock('#server/services/bank/sync.service', () => ({ syncAllBankConnections }))

// `defineTask` est un auto-import Nitro : on fournit l'équivalent en test.
Object.assign(globalThis, { defineTask: <T>(definition: T): T => definition })

const { default: taskModule } = await import('../../server/tasks/bank/sync')

type BankSyncTask = {
    meta: { name: string }
    run: (event: { context: Record<string, unknown> }) => Promise<{ result: unknown }>
}

const task = taskModule as unknown as BankSyncTask

describe('tâche planifiée bank:sync', () => {
    beforeEach(() => {
        state.enabled = true
        syncAllBankConnections.mockReset()
    })

    it('ne fait rien quand la connexion bancaire est désactivée', async () => {
        state.enabled = false

        const result = await task.run({ context: {} })

        expect(result).toEqual({ result: { skipped: true, reason: 'disabled' } })
        expect(syncAllBankConnections).not.toHaveBeenCalled()
    })

    it('délègue au service avec la surcharge d’API configurée', async () => {
        const summary = { connections: 2, synced: 1, skipped: 1, failed: 0 }
        syncAllBankConnections.mockResolvedValue(summary)
        const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

        const result = await task.run({ context: {} })

        expect(syncAllBankConnections).toHaveBeenCalledWith({
            deps: { baseUrl: 'https://api.example.test' }
        })
        expect(result).toEqual({ result: summary })
        expect(info).toHaveBeenCalled()
        info.mockRestore()
    })
})
