import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '#server/db'
import { users } from '~~/drizzle/schema'
import {
    deleteUserData,
    getUserSessionMeta,
    updateUserEmail,
    updateUserPassword,
    updateUserTwoFactor
} from '#server/services/user.service'
import { createUser, resetDb } from '../helpers/db'

describe('sessionVersion', () => {
    beforeEach(async () => {
        await resetDb()
    })

    it('incrémente la version à chaque action sensible', async () => {
        const user = await createUser()

        const [password] = await updateUserPassword(user.id, 'nouveau-hash')
        expect(password?.sessionVersion).toBe(1)

        const [email] = await updateUserEmail(user.id, 'Nouvelle-Adresse@Example.com')
        expect(email?.sessionVersion).toBe(2)

        const [twoFactor] = await updateUserTwoFactor(user.id, true, 'SECRET')
        expect(twoFactor?.sessionVersion).toBe(3)

        await deleteUserData(user.id)

        const [row] = await db.select({ sessionVersion: users.sessionVersion, email: users.email })
            .from(users)
            .where(eq(users.id, user.id))

        // La suppression réelle retire la ligne : toute session existante
        // devient invalide faute d'utilisateur à résoudre.
        expect(row).toBeUndefined()
    })

    it('expose les métadonnées de session nécessaires au contrôle', async () => {
        const user = await createUser()
        await updateUserPassword(user.id, 'hash')

        const meta = await getUserSessionMeta(user.id)

        expect(meta?.id).toBe(user.id)
        expect(meta?.sessionVersion).toBe(1)
        expect(meta?.deletedAt).toBeNull()
    })
})
