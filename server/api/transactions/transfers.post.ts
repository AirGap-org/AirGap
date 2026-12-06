import {z} from 'zod'
import {createTransfer} from '#server/services/transactions.service'
import {assertAccountsAvailable} from '#server/utils/ownership'

const createTransferSchema = z.object({
    amount: z.number({message: 'Le montant est requis'})
        .positive('Le montant doit être positif')
        .max(1_000_000_000_000, 'Le montant est trop élevé'),
    description: z.string().trim().max(1000, 'La description ne peut pas dépasser 1000 caractères').nullish(),
    date: z.coerce.date({message: 'La date est requise'}),
    fromAccountId: z.string({message: 'Le compte source est requis'}).uuid('Compte source invalide'),
    toAccountId: z.string({message: 'Le compte destination est requis'}).uuid('Compte destination invalide'),
}).refine((value) => value.fromAccountId !== value.toAccountId, {
    message: 'Choisissez deux comptes différents.',
    path: ['toAccountId'],
})

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event)
    const body = await readValidatedBody(event, (b) => createTransferSchema.safeParse(b))

    if (!body.success) {
        throw createError({
            statusCode: 400,
            message: body.error.issues[0]?.message
        })
    }

    await assertAccountsAvailable([body.data.fromAccountId, body.data.toAccountId], user.id)

    try {
        return {
            success: true,
            ...await createTransfer({
                userId: user.id,
                fromAccountId: body.data.fromAccountId,
                toAccountId: body.data.toAccountId,
                amount: body.data.amount,
                date: body.data.date,
                description: body.data.description,
            })
        }
    } catch (error) {
        console.error('Erreur création virement :', error)
        throw createError({
            statusCode: 500,
            message: 'Impossible de créer le virement.'
        })
    }
})
