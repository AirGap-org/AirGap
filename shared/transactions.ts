/**
 * Origine d'une écriture AirGap.
 *
 * `manual` couvre la saisie et l'import CSV ; `enablebanking` la
 * synchronisation bancaire. Ce fichier est importable côté client et serveur :
 * il ne contient aucune dépendance Node.
 */
export const TRANSACTION_SOURCES = ['manual', 'enablebanking'] as const
export type TransactionSource = typeof TRANSACTION_SOURCES[number]
