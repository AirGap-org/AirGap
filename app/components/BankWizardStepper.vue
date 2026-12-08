<template>
  <nav class="card p-4" aria-label="Étapes de la connexion bancaire">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-[13px] font-medium text-foreground">
        {{ isMapping ? 'Finalisation' : `Étape ${currentIndex + 1} sur ${steps.length}` }}
      </p>
      <p class="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Clock class="h-3.5 w-3.5" aria-hidden="true" />
        ≈ {{ remainingMinutes }} min restantes
      </p>
    </div>

    <div
        class="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        :aria-valuenow="percent"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="`Progression : ${percent} %`"
    >
      <div
          class="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          :style="{ width: `${percent}%` }"
      />
    </div>

    <ol class="mt-4 grid grid-cols-5 gap-1">
      <li v-for="(step, index) in steps" :key="step.id" class="min-w-0">
        <button
            type="button"
            :disabled="!isAccessible(step.id) || step.id === current"
            :aria-current="step.id === current ? 'step' : undefined"
            :aria-label="`${step.label}${completed.has(step.id) ? ' (terminé)' : ''}${step.id === current ? ' (étape actuelle)' : ''}`"
            class="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center transition-colors disabled:cursor-not-allowed"
            :class="[
              step.id === current ? 'text-primary-600' : 'text-muted-foreground',
              isAccessible(step.id) && step.id !== current ? 'cursor-pointer hover:bg-accent hover:text-foreground' : '',
              !isAccessible(step.id) ? 'opacity-60' : '',
            ]"
            @click="emit('select', step.id)"
        >
          <span
              class="flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold"
              :class="step.id === current
                ? 'border-primary bg-primary text-primary-foreground'
                : completed.has(step.id)
                  ? 'border-positive/40 bg-positive/10 text-positive'
                  : 'border-border bg-card'"
          >
            <Check v-if="completed.has(step.id) && step.id !== current" class="h-3.5 w-3.5" aria-hidden="true" />
            <template v-else>{{ index + 1 }}</template>
          </span>
          <span class="line-clamp-2 text-xs leading-tight">{{ step.shortLabel }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Clock } from 'lucide-vue-next'
import {
  BANK_WIZARD_STEP_META,
  canAccessBankWizardStep,
  getBankWizardProgress,
  getBankWizardRemainingMinutes,
  isBankWizardStepCompleted,
} from '~/lib/bankWizard'
import type { BankWizardServerState, BankWizardViewStep } from '~/lib/bankWizard'
import { BANK_WIZARD_STEPS } from '~~/shared/bank'
import type { BankWizardStep } from '~~/shared/bank'

const props = defineProps<{
  current: BankWizardViewStep
  state: BankWizardServerState
}>()

const emit = defineEmits<{ select: [step: BankWizardStep] }>()

const steps = BANK_WIZARD_STEP_META
const isMapping = computed(() => props.current === 'mapping')
const currentIndex = computed(() => isMapping.value
    ? BANK_WIZARD_STEPS.length - 1
    : Math.max(0, BANK_WIZARD_STEPS.indexOf(props.current as BankWizardStep)))
const percent = computed(() => Math.round(getBankWizardProgress(props.current) * 100))
const remainingMinutes = computed(() => getBankWizardRemainingMinutes(props.current))
const completed = computed(() => new Set(
    BANK_WIZARD_STEPS.filter((step) => isBankWizardStepCompleted(step, props.state)),
))

const isAccessible = (step: BankWizardStep) => canAccessBankWizardStep(step, props.state)
</script>
