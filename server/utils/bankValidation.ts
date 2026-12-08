import type { H3Event } from 'h3'
import type { ZodType } from 'zod'
import { bankError } from '#server/utils/bankErrors'

/**
 * Valide le corps d'une requête bancaire et renvoie une erreur homogène
 * (code + action) au lieu d'un 400 brut.
 */
export const readBankValidatedBody = async <T>(event: H3Event, schema: ZodType<T>): Promise<T> => {
    const result = await readValidatedBody(event, (value) => schema.safeParse(value))

    if (!result.success) {
        throw bankError('BANK_INVALID_INPUT', {
            message: result.error.issues[0]?.message
        })
    }

    return result.data
}
