/**
 * Informations légales de l'instance, lues depuis `runtimeConfig.public.legal`.
 *
 * Toutes les valeurs sont publiques et renseignées par l'opérateur via les
 * variables `NUXT_PUBLIC_LEGAL_*`. Aucune donnée personnelle n'est codée en dur.
 */
export type LegalConfig = {
    operator: string
    address: string
    email: string
    host: string
    hostCountry: string
    publicationDirector: string
    jurisdiction: string
}

/** Date de révision éditoriale des pages légales. */
export const LEGAL_LAST_UPDATED = '10 décembre 2026'

const FIELD_LABELS: Record<keyof LegalConfig, string> = {
    operator: 'opérateur',
    address: 'adresse',
    email: 'email de contact',
    host: 'hébergeur',
    hostCountry: 'pays de l’hébergeur',
    publicationDirector: 'directeur de publication',
    jurisdiction: 'droit applicable',
}

const clean = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

export const useLegalConfig = () => {
    const runtimeConfig = useRuntimeConfig()
    const requestUrl = useRequestURL()
    const raw = (runtimeConfig.public.legal ?? {}) as Partial<LegalConfig>

    const config = computed<LegalConfig>(() => ({
        operator: clean(raw.operator),
        address: clean(raw.address),
        email: clean(raw.email),
        host: clean(raw.host),
        hostCountry: clean(raw.hostCountry),
        // À défaut de directeur de publication explicite, l'éditeur en tient
        // lieu (pratique courante pour une instance personnelle).
        publicationDirector: clean(raw.publicationDirector) || clean(raw.operator),
        jurisdiction: clean(raw.jurisdiction),
    }))

    const missing = computed(() => (Object.keys(FIELD_LABELS) as (keyof LegalConfig)[])
        .filter((key) => !config.value[key])
        .map((key) => FIELD_LABELS[key]))

    const isComplete = computed(() => missing.value.length === 0)

    const instanceUrl = useState('legal-instance-url', () => clean(runtimeConfig.public.appUrl) || requestUrl.origin)

    const emailHref = computed(() => config.value.email ? `mailto:${config.value.email}` : '')

    return { config, missing, isComplete, instanceUrl, emailHref }
}
