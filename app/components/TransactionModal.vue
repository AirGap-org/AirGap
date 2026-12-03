<template>
  <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center">
    <div class="fixed inset-0 dark:bg-neutral-900/60 backdrop-blur-sm" @click="closeModal"/>

    <Card class="w-full max-w-md mx-auto relative bg-white dark:bg-neutral-900 rounded-lg shadow-sm border border-gray-500 dark:border-neutral-700 hover:shadow-md transition-shadow duration-300">
      <CardHeader>
        <CardTitle class="text-neutral-900 dark:text-white">
          {{ isEditing ? 'Modifier la transaction' : 'Nouvelle transaction' }}
        </CardTitle>
      </CardHeader>

      <form class="space-y-4" @submit.prevent="submitForm">
        <CardContent>
          <Field>
            <FieldLabel for="description" class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Description
            </FieldLabel>
            <Input
                id="description"
                v-model="form.description"
                type="text"
                class="w-full px-3 py-2 dark:border-button-1 focus:outline-none focus:ring-1 focus:ring-button-3 transition-colors"
                placeholder="Ex: Salaire, Courses Leclerc, Loyer..."
                aria-label="Description de la transaction"
                required
            />
          </Field>
          <Field>
            <FieldLabel
for="amount"
                        class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mt-2">Montant
            </FieldLabel>
            <div class="relative">
              <Input
                  id="amount"
                  v-model.number="form.amount"
                  type="number"
                  class="w-full px-3 py-2 dark:border-button-1 focus:outline-none focus:ring-1 focus:ring-button-3 transition-colors"
                  step="any"
                  placeholder="0.00"
                  aria-label="Montant de la transaction"
                  required
              />
              <span class="absolute right-10 top-1/2 transform -translate-y-1/2 text-neutral-500">€</span>
            </div>
          </Field>
          <Field>
            <RadioGroup
v-model="form.type"
                        class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mt-4 mb-4">
              <div class="flex gap-3 mt-1">
                <RadioGroupItem
                    id="income-menu"
                    value="income"
                    class="mr-2"
                />
                <Label for="income-menu" class="text-primary-550 font-medium">Revenu</Label>
                <RadioGroupItem
                    id="expense-menu"
                    value="expense"
                    class="mr-2"
                />
                <Label for="expense-menu" class="text-red-500 font-medium">Dépense</Label>
              </div>
            </RadioGroup>
          </Field>
          <Field class="mb-3">
            <FieldLabel for="account" class="block text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Compte
            </FieldLabel>
            <Select v-model="form.accountId">
              <SelectTrigger id="account" class="w-full" required>
                <SelectValue placeholder="Sélectionnez un compte"/>
              </SelectTrigger>
              <SelectContent class="dark:bg-neutral-700 bg-white">
                <SelectItem
v-for="account in activeAccounts"
                            :key="account.id"
                            :value="account.id"
                            class="hover:dark:bg-neutral-800 hover:bg-neutral-400 cursor-pointer">
                  {{ account.accountName }} — {{ formatCurrency(account.currentBalance) }}
                </SelectItem>
              </SelectContent>
            </Select>
            <p v-if="activeAccounts.length === 0" class="text-xs text-red-500 mt-1">
              Créez d’abord un compte dans “Comptes”.
            </p>
            <p
                v-if="accountChanged"
                class="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Cette transaction va quitter le compte « {{ originalAccountName || 'd’origine' }} ».
              Elle ne comptera plus dans les budgets de ce compte.
            </p>
          </Field>

          <Field class="mb-3">
            <FieldLabel
for="category"
                        class="block text-sm font-medium text-neutral-700 dark:text-neutral-300">Catégorie
            </FieldLabel>
            <Select
                v-model="form.categoryId"
                aria-label="Sélectionnez une catégorie"
            >
              <SelectTrigger
                  id="category"
                  class="w-full "
                  :disabled="isLoadingCategories"
                  required
              >
                <SelectValue placeholder="Sélectionnez une catégorie"/>
              </SelectTrigger>
              <SelectContent class="dark:bg-neutral-700 bg-white">
                <SelectItem v-for="cat in filteredCategories" :key="cat.id" class="hover:dark:bg-neutral-800 hover:bg-neutral-400 cursor-pointer" :value="cat.id.toString()">
                  {{ cat.name }}
                </SelectItem>
              </SelectContent>
            </Select>

            <p v-if="filteredCategories.length === 0 && !isLoadingCategories" class="text-xs text-orange-500 mt-1">
              Aucune catégorie trouvée pour ce type.
            </p>
          </Field>

          <Field class="mt-3">
            <Popover>
              <PopoverTrigger as-child>
                <Button
                    variant="outline"
                    :class="cn(
          'w-[280px] justify-start text-left font-normal',
          !form.date && 'text-muted-foreground',
        )"
                >
                  <CalendarIcon class="mr-2 h-4 w-4"/>
                  {{ form.date ? form.date.toString() : "Sélectionnez une date" }}
                </Button>
              </PopoverTrigger>
              <PopoverContent class="w-auto p-0 dark:bg-neutral-700 bg-white" align="start">
                <Calendar
                    v-model="form.date"
                    class= "cursor-pointer"
                />
              </PopoverContent>
            </Popover>
          </Field>
        </CardContent>
        <CardFooter class="gap-3">
          <Button
              type="button"
              class="w-full cursor-pointer border-primary-50 text-neutral-700 dark:text-neutral-300 bg-neutral-500 dark:bg-neutral-700 hover:dark:bg-neutral-600 hover:bg-neutral-400 transition-colors"
              @click="closeModal"
          >
            Annuler
          </Button>
          <Button
              type="submit"
              class="w-full cursor-pointer text-primary-50 bg-primary-500 hover:bg-primary-600 transition-colors"
              :disabled="isLoading"
          >
            <span v-if="isLoading">En cours...</span>
            <span v-else>{{ isEditing ? 'Enregistrer' : 'Ajouter' }}</span>
          </Button>
        </CardFooter>
      </form>
    </Card>
  </div>
</template>

<script setup>
import {ref, onMounted, computed, watch} from 'vue';
import {SelectContent, SelectItem, SelectTrigger, SelectValue} from "~/components/ui/select/index.js";
import {CalendarIcon} from 'lucide-vue-next';
import {cn} from "~/lib/utils.ts";

// --- PROPS & EMITS ---
const props = defineProps({
  modelValue: Boolean,
  transaction: {
    type: Object,
    default: null
  }
});
const emits = defineEmits(['update:modelValue', 'transaction-added', 'transaction-updated']);

// --- STATE ---
const isLoading = ref(false);
const isLoadingCategories = ref(true);
const allCategories = ref([]);
const allAccounts = ref([]);
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emits('update:modelValue', value)
});
const isEditing = computed(() => !!props.transaction);
const today = new Date().toISOString().split('T')[0];
const form = ref({
  description: '',
  amount: '',
  type: '',
  accountId: null,
  categoryId: null,
  date: undefined,
});

// --- API : CHARGEMENT CATÉGORIES ---
onMounted(async () => {
  try {
    isLoadingCategories.value = true;
    const [categoriesResponse, accountsResponse] = await Promise.all([
      $fetch('/api/categories'),
      $fetch('/api/accounts')
    ]);
    allCategories.value = categoriesResponse.categories || [];
    allAccounts.value = accountsResponse.accounts || [];
    if (!form.value.accountId) {
      const defaultAccount = allAccounts.value.find((account) => !account.isArchived);
      form.value.accountId = defaultAccount?.id ?? null;
    }
  } catch (e) {
    console.error("Erreur lors du chargement des catégories/comptes:", e);
  } finally {
    isLoadingCategories.value = false;
  }
});

const activeAccounts = computed(() => allAccounts.value.filter((account) => !account.isArchived));

const originalAccountName = computed(() => {
  const originalAccountId = props.transaction?.accountId
  if (!originalAccountId) return ''

  return allAccounts.value.find((account) => account.id === originalAccountId)?.accountName || ''
});

const accountChanged = computed(() => Boolean(
  isEditing.value
  && props.transaction?.accountId
  && form.value.accountId
  && form.value.accountId !== props.transaction.accountId
));

const formatCurrency = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR'
}).format(Number(value) || 0);

// --- COMPUTED : FILTRAGE ---
const filteredCategories = computed(() => {
  const currentEnum = form.value.type === 'income' ? 'revenu' : 'depense';
  return allCategories.value.filter(c => {
    return c.typeTransaction === currentEnum;
  });
});

// --- WATCHERS ---

watch(() => form.value.type, (newType, oldType) => {
  if (oldType && !props.transaction) {
    form.value.categoryId = null;
  } else if (oldType && props.transaction) {
    const initialType = props.transaction.typeTransaction === 'revenu' ? 'income' : 'expense';
    if (newType !== initialType) {
      form.value.categoryId = null;
    }
  }
});

watch(
    () => props.transaction,
    (newTransaction) => {
      if (newTransaction) {
        const formType = newTransaction.typeTransaction === 'revenu' ? 'income' : 'expense';
        let formattedDate = today;
        if (newTransaction.date) {
          formattedDate = new Date(newTransaction.date).toISOString().split('T')[0];
        }
        form.value = {
          description: newTransaction.description,
          amount: newTransaction.amount,
          type: formType,
          accountId: newTransaction.accountId || null,
          categoryId: newTransaction.categoryId || null,
          date: formattedDate
        };
      }
    },
    {immediate: true}
);

// --- SUBMIT ---
const submitForm = async () => {

  if (!form.value.date) {
    alert("Attention la date n'est pas sélectionnée.");
    return;
  }

  if (!form.value.accountId) {
    alert("Attention le compte n'est pas sélectionné.");
    return;
  }

  if (!form.value.categoryId) {
    alert("Attention la catégorie n'est pas sélectionnée.");
    return;
  }

  if (!form.value.type) {
    alert("Attention le type n'est pas sélectionné.");
    return;
  }

  try {
    isLoading.value = true;

    const typeFormat= form.value.type === 'income' ? 'revenu' : 'depense';

    const payload = {
      description: form.value.description,
      amount: Number(form.value.amount),
      date: form.value.date ? form.value.date.toString() : undefined,
      typeTransaction: typeFormat,
      categoryId: form.value.categoryId,
      accountId: form.value.accountId
    };

    let response;

    if (isEditing.value) {
      response = await $fetch(`/api/transactions/${props.transaction.id}`, {
        method: 'PATCH',
        body: payload
      });
      emits('transaction-updated', response.transaction || response);
    } else {
      response = await $fetch('/api/transactions', {
        method: 'POST',
        body: payload
      });
      emits('transaction-added', response.transaction || response);
    }
    closeModal();
  } catch (error) {
    console.error('Erreur:', error);
    const message = error.response?._data?.statusMessage || error.message || "Erreur d'enregistrement";
    alert("Erreur : " + message);
  } finally {
    isLoading.value = false;
  }
};

// --- ACTIONS ---
const closeModal = () => {
  isOpen.value = false;
}
</script>