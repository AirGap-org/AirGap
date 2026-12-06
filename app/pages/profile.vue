<template>
  <div>
    <PageHeader title="Profil" description="Votre identité et la sécurité du compte." />

    <div v-if="error" role="alert" class="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
      {{ error }}
    </div>
    <div v-if="success" role="status" class="mb-4 rounded-lg border border-positive/30 bg-positive/5 px-4 py-3 text-sm text-positive">
      {{ success }}
    </div>

    <div class="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div class="space-y-4">
        <section class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Identité</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Le nom affiché dans l'application.</p>
          <form class="mt-4 space-y-3" @submit.prevent="updateProfile">
            <div>
              <label for="profile-name" class="mb-1.5 block text-[13px] font-medium text-foreground">Nom</label>
              <input id="profile-name" v-model="profileForm.name" type="text" class="input-base" autocomplete="name">
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="btn btn-ghost" @click="resetProfileForm">Annuler</button>
              <button type="submit" class="btn btn-primary" :disabled="!isProfileValid || isLoading">
                {{ isLoading ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </form>
        </section>

        <section v-if="authProvider === 'local'" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Email</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">L'adresse utilisée pour vous connecter.</p>
          <form class="mt-4 space-y-3" @submit.prevent="updateEmail">
            <div>
              <label for="profile-email" class="mb-1.5 block text-[13px] font-medium text-foreground">Email</label>
              <input id="profile-email" v-model="emailForm.email" type="email" class="input-base" autocomplete="email" placeholder="nom@domaine.com">
            </div>
            <div>
              <label for="profile-email-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Mot de passe actuel</label>
              <input id="profile-email-password" v-model="emailForm.currentPassword" type="password" class="input-base" autocomplete="current-password" placeholder="Requis pour changer l'email">
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="btn btn-ghost" @click="resetEmailForm">Annuler</button>
              <button type="submit" class="btn btn-primary" :disabled="!isEmailValid || isLoading">
                {{ isLoading ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </form>
        </section>

        <section v-if="authProvider === 'local'" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Mot de passe</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">8 caractères minimum.</p>
          <form class="mt-4 space-y-3" @submit.prevent="updatePassword">
            <div>
              <label for="profile-current-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Mot de passe actuel</label>
              <input id="profile-current-password" v-model="passwordForm.currentPassword" type="password" class="input-base" autocomplete="current-password">
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label for="profile-new-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Nouveau</label>
                <input id="profile-new-password" v-model="passwordForm.newPassword" type="password" class="input-base" autocomplete="new-password" placeholder="Min. 8 caractères">
              </div>
              <div>
                <label for="profile-confirm-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Confirmer</label>
                <input
                    id="profile-confirm-password"
                    v-model="passwordForm.confirmPassword"
                    type="password"
                    class="input-base"
                    :class="passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword ? 'border-negative' : ''"
                    autocomplete="new-password"
                >
              </div>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" class="btn btn-ghost" @click="resetPasswordForm">Annuler</button>
              <button type="submit" class="btn btn-primary" :disabled="!isPasswordValid || isLoading">
                {{ isLoading ? 'Enregistrement…' : 'Enregistrer' }}
              </button>
            </div>
          </form>
        </section>
      </div>

      <div class="space-y-4">
        <TwoFactorSettings v-if="authProvider === 'local'" />

        <section id="export" class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Vos données</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">
            Téléchargez un fichier JSON contenant vos comptes, budgets, transactions et catégories.
          </p>
          <button type="button" class="btn btn-outline mt-4" @click="isExportDialogOpen = true">
            <Download class="h-4 w-4" aria-hidden="true" />
            Exporter mes données
          </button>
        </section>

        <section class="card p-5">
          <h2 class="text-sm font-semibold text-foreground">Session</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Déconnectez-vous de cet appareil.</p>
          <button type="button" class="btn btn-outline mt-4" :disabled="isLoading" @click="logout">
            <LogOut class="h-4 w-4" aria-hidden="true" />
            Se déconnecter
          </button>
        </section>

        <section class="card border-destructive/30 p-5">
          <h2 class="text-sm font-semibold text-negative">Zone sensible</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">La suppression du compte est définitive.</p>
          <button
              type="button"
              class="btn mt-4 border border-destructive/30 bg-destructive/5 text-negative hover:bg-destructive/10"
              @click="isDeleteDialogOpen = true"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
            Supprimer mon compte
          </button>
        </section>
      </div>
    </div>

    <AppModal
        v-model="isExportDialogOpen"
        title="Exporter mes données"
        description="Le fichier est généré à la demande et contient vos données personnelles."
    >
      <div class="space-y-3">
        <p class="text-sm text-muted-foreground">
          Vous pourrez l'ouvrir avec n'importe quel éditeur de texte ou l'importer dans un tableur.
        </p>
        <div v-if="authProvider === 'local'">
          <label for="export-password" class="mb-1.5 block text-[13px] font-medium text-foreground">Mot de passe actuel</label>
          <input
              id="export-password"
              v-model="exportPassword"
              type="password"
              class="input-base"
              autocomplete="current-password"
              placeholder="Requis pour exporter"
          >
        </div>
      </div>

      <template #footer>
        <button type="button" class="btn btn-ghost" @click="isExportDialogOpen = false; exportPassword = ''">Annuler</button>
        <button
            type="button"
            class="btn btn-primary"
            :disabled="exportLoading || (authProvider === 'local' && !exportPassword)"
            @click="downloadExport"
        >
          {{ exportLoading ? 'Préparation…' : 'Télécharger le JSON' }}
        </button>
      </template>
    </AppModal>

    <AppModal
        v-model="isDeleteDialogOpen"
        title="Supprimer le compte"
        description="Cette action est irréversible et supprime toutes vos données."
    >
      <div class="space-y-3">
        <p v-if="authProvider === 'local'" class="text-sm text-muted-foreground">
          Saisissez votre mot de passe actuel pour confirmer.
        </p>
        <input
            v-if="authProvider === 'local'"
            v-model="passwordForDeletion"
            type="password"
            class="input-base"
            placeholder="Votre mot de passe actuel"
            aria-label="Mot de passe pour confirmer la suppression"
        >
      </div>

      <template #footer>
        <button type="button" class="btn btn-ghost" @click="isDeleteDialogOpen = false; passwordForDeletion = ''">Annuler</button>
        <button
            type="button"
            class="btn bg-destructive text-destructive-foreground"
            :disabled="(authProvider === 'local' && !passwordForDeletion) || isLoading"
            @click="confirmDeleteAccount"
        >
          {{ isLoading ? 'Suppression…' : 'Confirmer la suppression' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { z } from 'zod'
import { Download, LogOut, Trash2 } from 'lucide-vue-next'
import TwoFactorSettings from '~/components/TwoFactorSettings.vue'
import { useToast } from '~/composables/useToast'

const getErrorMessage = (err: unknown, fallback: string) => {
  if (typeof err === 'object' && err !== null && 'data' in err) {
    const data = (err as { data?: { message?: string } }).data
    if (data?.message) return data.message
  }
  return fallback
}

useHead({ title: 'AirGap | Profil' })
definePageMeta({ middleware: ['authenticated'] })

const { user, clear, fetch: refreshSession } = useUserSession()
const { show } = useToast()
const isLoading = ref(false)
const error = ref('')
const success = ref('')
const isDeleteDialogOpen = ref(false)
const passwordForDeletion = ref('')
const authProvider = ref('')
const isExportDialogOpen = ref(false)
const exportPassword = ref('')
const exportLoading = ref(false)

const profileForm = ref({ name: '' })
const emailForm = ref({ email: '', currentPassword: '' })
const passwordForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' })

watchEffect(() => {
  if (user.value) {
    profileForm.value.name = user.value.name || ''
    emailForm.value.email = user.value.email || ''
    authProvider.value = user.value.authProvider || 'local'
  }
})

const isPasswordValid = computed(() => {
  const { currentPassword, newPassword, confirmPassword } = passwordForm.value
  if (currentPassword || newPassword || confirmPassword) {
    return Boolean(currentPassword) && newPassword.length >= 8 && newPassword === confirmPassword
  }
  return false
})

const isProfileValid = computed(() => {
  const newName = profileForm.value.name?.trim()
  const currentName = user.value?.name || ''
  return Boolean(newName) && newName !== currentName
})

const emailClientSchema = z.email()

const isEmailValid = computed(() => {
  const newEmail = emailForm.value.email?.trim()
  const currentEmail = user.value?.email || ''
  if (!newEmail || newEmail === currentEmail) return false
  if (!emailForm.value.currentPassword) return false
  return emailClientSchema.safeParse(newEmail).success
})

function resetProfileForm() {
  error.value = ''
  success.value = ''
  profileForm.value.name = user.value?.name || ''
}

function resetPasswordForm() {
  error.value = ''
  success.value = ''
  passwordForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
}

function resetEmailForm() {
  error.value = ''
  success.value = ''
  emailForm.value = { email: user.value?.email || '', currentPassword: '' }
}

async function updateProfile() {
  error.value = ''
  success.value = ''
  isLoading.value = true
  try {
    await $fetch('/api/user/profile', { method: 'PATCH', body: { name: profileForm.value.name } })
    await refreshSession()
    success.value = 'Profil mis à jour avec succès !'
  } catch (err) {
    error.value = getErrorMessage(err, 'Erreur lors de la mise à jour.')
  } finally {
    isLoading.value = false
  }
}

async function updateEmail() {
  error.value = ''
  success.value = ''
  isLoading.value = true
  try {
    await $fetch('/api/user/email', {
      method: 'PATCH',
      body: { email: emailForm.value.email, currentPassword: emailForm.value.currentPassword }
    })
    emailForm.value.currentPassword = ''
    await refreshSession()
    success.value = 'Email mis à jour avec succès !'
  } catch (err) {
    error.value = getErrorMessage(err, "Erreur lors de la mise à jour de l'email.")
  } finally {
    isLoading.value = false
  }
}

async function downloadExport() {
  error.value = ''
  exportLoading.value = true

  try {
    const response = await $fetch.raw<Blob>('/api/user/export', {
      method: 'POST',
      body: { password: exportPassword.value || undefined },
      responseType: 'blob',
    })

    const blob = response._data
    if (!blob) throw new Error('Réponse vide')

    const disposition = response.headers.get('content-disposition') || ''
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] || 'airgap-export.json'
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)

    isExportDialogOpen.value = false
    exportPassword.value = ''
    show('Export généré avec succès.', { tone: 'positive' })
  } catch (err) {
    show(getErrorMessage(err, "Erreur lors de l'export des données."), { tone: 'negative' })
  } finally {
    exportLoading.value = false
  }
}

async function updatePassword() {
  if (!passwordForm.value.currentPassword) return
  try {
    await $fetch('/api/user/password', {
      method: 'PATCH',
      body: {
        currentPassword: passwordForm.value.currentPassword,
        newPassword: passwordForm.value.newPassword,
        confirmPassword: passwordForm.value.confirmPassword
      },
    })
    success.value = 'Mot de passe mis à jour avec succès !'
    passwordForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
  } catch (err) {
    error.value = getErrorMessage(err, 'Erreur lors de la mise à jour du mot de passe.')
  }
}

async function logout() {
  isLoading.value = true
  try {
    await clear()
    await navigateTo('/login')
  } finally {
    isLoading.value = false
  }
}

async function confirmDeleteAccount() {
  isLoading.value = true
  error.value = ''
  try {
    await $fetch('/api/user/account', {
      method: 'DELETE',
      body: authProvider.value === 'local' ? { password: passwordForDeletion.value } : {}
    })
    isDeleteDialogOpen.value = false
    await clear()
    await navigateTo('/login')
  } catch (err) {
    show(getErrorMessage(err, 'Erreur lors de la suppression'), { tone: 'negative' })
    passwordForDeletion.value = ''
  } finally {
    isLoading.value = false
  }
}
</script>
