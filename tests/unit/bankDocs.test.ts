import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

const DOC_FILES = [
    'README.md',
    'docs/bank/guide-utilisateur.md',
    'docs/bank/troubleshooting.md',
    'docs/bank/beta-report.md',
    'docs/legal/privacy.md',
    'docs/legal/terms.md'
]

const readDoc = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8')

describe('documentation connexion bancaire', () => {
    it('couvre le guide, le dépannage et les modèles légaux', () => {
        for (const path of DOC_FILES) {
            expect(existsSync(resolve(ROOT, path)), path).toBe(true)
        }

        expect(readDoc('README.md')).toContain('Connexion bancaire (Enable Banking)')
        expect(readDoc('docs/bank/guide-utilisateur.md')).toContain('Comprendre les deux connexions')
        expect(readDoc('docs/bank/troubleshooting.md')).toContain('Copier le diagnostic')
        expect(readDoc('docs/bank/troubleshooting.md')).toContain('Limite Crédit Mutuel')
        expect(readDoc('docs/bank/beta-report.md')).toContain('Critères go / no-go GA')
        expect(readDoc('docs/legal/privacy.md')).toContain('Politique de confidentialité')
        expect(readDoc('docs/legal/terms.md')).toContain("Conditions d'utilisation")
    })

    it('ne contient aucun secret réel', () => {
        for (const path of DOC_FILES) {
            const raw = readDoc(path)

            expect(raw, path).not.toMatch(/BEGIN [A-Z ]*PRIVATE KEY/)
            expect(raw, path).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/)
        }
    })

    it('ne contient aucun lien relatif cassé', () => {
        const broken: string[] = []

        for (const path of DOC_FILES) {
            const raw = readDoc(path)
            const linkPattern = /\]\(([^)\s]+)\)/g

            for (const match of raw.matchAll(linkPattern)) {
                const target = match[1]
                if (!target || /^(https?:|mailto:|#)/.test(target)) continue

                const relative = target.split('#')[0]
                if (!relative) continue

                const absolute = resolve(dirname(resolve(ROOT, path)), relative)
                if (!existsSync(absolute)) broken.push(`${path} → ${target}`)
            }
        }

        expect(broken).toEqual([])
    })
})
