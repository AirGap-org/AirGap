<template>
  <div>

      <div class="flex justify-center mb-10 w-full">
        <div
            class="z-20 flex w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-muted p-1 sm:w-auto">
          <Button
v-for="p in ['month', 'quarter', 'year']"
              :key="p"
              variant="ghost"
              class="flex-1 cursor-pointer whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium transition-colors sm:flex-none sm:px-5"
              :class="period === p
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'"
              @click="changePeriod(p)"
          >
            {{ p === 'month' ? 'Mois' : p === 'quarter' ? 'Trimestre' : 'Année' }}
          </Button>
          <template v-for="type in activePeriodSelectors" :key="type.key">
            <div class="hidden sm:block h-4 w-px bg-gray-300 dark:bg-neutral-600 mx-1"/>
            <div class="relative mt-2 w-full sm:mt-0 sm:w-auto">
              <Button
variant="ghost"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:w-auto"
                  @click="type.toggleMenu()"
              >
                {{ type.label }}
                <svg
xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 transition-transform"
                     :class="type.isOpen ? 'rotate-180' : ''" viewBox="0 0 20 20" fill="currentColor">
                  <path
fill-rule="evenodd"
                        d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                        clip-rule="evenodd"/>
                </svg>
              </Button>
              <div
v-if="type.isOpen"
                   class="absolute right-0 top-full z-50 mt-2 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg sm:w-32">
                <Button
v-for="option in type.options"
                    :key="option.value"
                    variant="ghost"
                    class="w-full cursor-pointer px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                    :class="type.isSelected(option.value) ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground'"
                    @click="type.select(option.value)"
                >
                  {{ option.label }}
                </Button>
              </div>
            </div>
          </template>
        </div>
      </div>

      <Card
          class="mb-6 rounded-xl border border-border bg-card p-6 transition-colors">
        <CardHeader>
          <CardTitle class="text-foreground">Cashflow</CardTitle>
          <CardDescription class="mt-1 text-muted-foreground">Visualisation des mouvements
            financiers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClientOnly>
            <div v-if="cleanTransactions.length === 0" class="flex items-center justify-center">
              <p>Aucune donnée.</p>
            </div>
            <div v-else class="flex flex-col h-full w-full dark:unovis-dark-mode">
              <div class="relative w-full h-[420px] sm:h-[480px] lg:h-[560px] overflow-x-auto overflow-y-hidden rounded-lg px-1 sm:px-0">
                <ChartContainer class="h-full w-[780px] min-w-[780px] sm:w-full sm:min-w-0 !aspect-auto" :config="chartConfig">
                  <VisSingleContainer :data="cashFlow" class="h-full w-full sankeyGraph">
                    <VisSankey
                        :node-id="(d) => d.id"
                        :node-label="(d) => d.label"
                        :source="(d) => d.source"
                        :target="(d) => d.target"
                        :value="(d) => d.value"
                        :node-color="(d) => ({
                                               income: THEME.colors.income,
                                               expense: THEME.colors.expense,
                                               budget: THEME.colors.balance
                        }[d.type])"
                        :node-width="20"
                        :node-padding="12"
                        :node-horizontal-spacing="170"
                        :label-fit="'wrap'"
                        :label-max-width="220"
                        :label-force-word-break="true"
                    />
                    <ChartTooltip/>
                  </VisSingleContainer>
                </ChartContainer>
              </div>
            </div>
          </ClientOnly>
        </CardContent>
      </Card>

      <div class="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
            class="rounded-xl border border-border bg-card transition-colors">
          <CardHeader>
            <CardTitle class="tracking-tight text-foreground">Revenus vs Dépenses</CardTitle>
            <CardDescription class="text-muted-foreground">Comparatif des volumes</CardDescription>
          </CardHeader>
          <CardContent>
            <ClientOnly>
              <div v-if="incomeVsExpensesData.length === 0" class="flex items-center justify-center">
                <p>Aucune donnée pour cette période.</p>
              </div>
              <div v-else class="flex flex-col h-full w-full dark:unovis-dark-mode">
                <ChartContainer class="h-[350px]" :config="chartConfig">
                  <VisXYContainer :data="incomeVsExpensesData">
                    <VisGroupedBar
                        :key="period"
                        :x="(d, i) => i"
                        :y="[(d) => d.income, (d) => d.expense]"
                        :color="(d, i) => (i === 0 ? d.income : d.expense) > 0 ? [THEME.colors.income, THEME.colors.expense][i] : 'transparent'"
                        :group-padding="0"
                        :bar-padding="0.4"
                        :bar-max-width="40"
                    />
                    <VisAxis
                        type="x"
                        :tick-values="incomeVsExpensesData.map((_, i) => i).filter(i => period !== 'month' || i % 5 === 0 || i === incomeVsExpensesData.length - 1)"
                        :tick-format="(i) => incomeVsExpensesData[i]?.dateLabel"
                        :tick-line="false"
                        :domain-line="false"
                        :grid-line="false"
                    />
                    <VisAxis type="y" :num-ticks="3" :tick-line="false" :domain-line="false" :tick-format="formatEuro"/>
                    <ChartTooltip/>
                    <ChartCrosshair
                        :template="componentToString(chartConfig, ChartTooltipContent, { labelKey: 'dateLabel' })"
                        :color="(d, i) => [THEME.colors.income, THEME.colors.expense][i]"
                    />
                  </VisXYContainer>
                </ChartContainer>
              </div>
            </ClientOnly>
          </CardContent>
        </Card>

        <Card
            class="rounded-xl border border-border bg-card transition-colors">
          <CardHeader>
            <CardTitle class="tracking-tight text-foreground">Solde du compte</CardTitle>
            <CardDescription class="text-muted-foreground">Évolution du solde réel</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer class="h-[350px]" :config="chartConfig">
              <VisXYContainer :data="currentYearBalanceData">
                <VisArea
:x="(d, i) => i" :y="[(d) => d.balance]" :color="() => chartConfig.income.color"
                         :opacity="0.3"/>
                <VisLine
:x="(d, i) => i" :y="[(d) => d.balance]" :color="() => chartConfig.income.color"
                         :line-width="2.5"/>
                <VisAxis
type="x" :tick-line="false" :domain-line="false" :grid-line="false" :num-ticks="6"
                         :tick-format="(d, i) => currentYearBalanceData[i]?.dateLabel"/>
                <VisAxis type="y" :num-ticks="5" :tick-line="false" :domain-line="false" :tick-format="formatEuro"/>
                <ChartTooltip/>
                <ChartCrosshair
                    :template="componentToString(chartConfig, ChartTooltipContent, { labelKey: 'dateLabel' })"
                    :color="() => THEME.colors.income"
                />
              </VisXYContainer>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>
  </div>
</template>

<script setup>
import {ref, computed} from 'vue';
import {VisArea, VisAxis, VisLine, VisXYContainer, VisSankey, VisSingleContainer, VisGroupedBar} from "@unovis/vue";
import {ChartContainer, ChartCrosshair, ChartTooltip, ChartTooltipContent} from "@/components/ui/chart";
import {componentToString} from "@/components/ui/chart/utils";
import {buildBalanceSeries, buildIncomeExpenseSeries} from '~/lib/dashboardSeries';

const props = defineProps({
  accountId: {
    type: String,
    default: ''
  }
});

const formatEuro = (value) => new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2
}).format(value);

const THEME = {colors: {balance: '#94a3b8', income: '#00a63e', expense: '#fb2c36'}};

const chartConfig = {
  balance: {
    label: "Solde",
    color: THEME.colors.income,
    valueFormatter: formatEuro
  },
  income: { label: "Revenus", color: THEME.colors.income, valueFormatter: formatEuro },
  expense: { label: "Dépenses", color: THEME.colors.expense, valueFormatter: formatEuro },
};

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;
const CURRENT_QUARTER = Math.floor(new Date().getMonth() / 3) + 1;

const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const quarterLabels = {1: "Jan. - Mars", 2: "Avr. - Juin", 3: "Juil. - Sept.", 4: "Oct. - Déc."};

const period = ref('month');
const selectedYear = ref(CURRENT_YEAR);
const selectedMonth = ref(CURRENT_MONTH);
const selectedQuarter = ref(CURRENT_QUARTER);

const isYearMenuOpen = ref(false);
const isMonthMenuOpen = ref(false);
const isQuarterMenuOpen = ref(false);

const {data: anneesData} = await useFetch('/api/calendar/years');
const {data: trimestresData} = await useFetch('/api/calendar/quarters');
const {data: moisData} = await useFetch('/api/calendar/months');

const {data: transactionsData} = await useFetch('/api/calendar/', {
  key: 'dynamic-transactions',
  query: {
    year: selectedYear,
    month: computed(() => period.value === 'month' ? selectedMonth.value : undefined),
    quarter: computed(() => period.value === 'quarter' ? selectedQuarter.value : undefined),
    accountId: computed(() => props.accountId || undefined),
  }
});

// Le cashflow reste global : il ne dépend pas du compte sélectionné.
const {data: globalTransactionsData} = await useFetch('/api/calendar/', {
  key: 'global-transactions',
  query: {
    year: selectedYear,
    month: computed(() => period.value === 'month' ? selectedMonth.value : undefined),
    quarter: computed(() => period.value === 'quarter' ? selectedQuarter.value : undefined),
  }
});

const {data: balanceData} = await useFetch('/api/calendar/', {
  key: 'balance-series',
  query: {
    year: selectedYear,
    accountId: computed(() => props.accountId || undefined),
  }
});

const activePeriodSelectors = computed(() => {
  if (period.value === 'year') return [{
    key: 'year', label: selectedYear.value, isOpen: isYearMenuOpen.value,
    toggleMenu: () => isYearMenuOpen.value = !isYearMenuOpen.value,
    options: (anneesData.value?.years || []).map(y => ({value: y, label: y})),
    isSelected: (v) => Number(selectedYear.value) === Number(v),
    select: (v) => {
      selectedYear.value = v;
      isYearMenuOpen.value = false;
    },
  }];
  if (period.value === 'month') return [{
    key: 'month', label: monthNames[selectedMonth.value - 1], isOpen: isMonthMenuOpen.value,
    toggleMenu: () => isMonthMenuOpen.value = !isMonthMenuOpen.value,
    options: [...(moisData.value?.months || [])].sort((a, b) => a - b).map(m => ({value: m, label: monthNames[m - 1]})),
    isSelected: (v) => Number(selectedMonth.value) === Number(v),
    select: (v) => {
      selectedMonth.value = v;
      isMonthMenuOpen.value = false;
    },
  }];
  if (period.value === 'quarter') return [{
    key: 'quarter', label: quarterLabels[selectedQuarter.value], isOpen: isQuarterMenuOpen.value,
    toggleMenu: () => isQuarterMenuOpen.value = !isQuarterMenuOpen.value,
    options: (trimestresData.value?.quarters || []).map(q => ({value: q, label: quarterLabels[q]})),
    isSelected: (v) => Number(selectedQuarter.value) === Number(v),
    select: (v) => {
      selectedQuarter.value = v;
      isQuarterMenuOpen.value = false;
    },
  }];
  return [];
});

const changePeriod = (p) => {
  if (period.value === p) return;
  period.value = p;
  selectedYear.value = CURRENT_YEAR;
  selectedMonth.value = CURRENT_MONTH;
  selectedQuarter.value = CURRENT_QUARTER;
};

const mapTransactions = (data) =>
    (data?.transactions || [])
        .map(t => ({
          ...t,
          categoryName: t.category?.name || t.categoryName || 'Autre',
          dateObj: new Date(t.date),
          amount: Math.abs(Number(t.amount)),
          typeStr: t.typeStr || (Number(t.amount) >= 0 ? 'income' : 'expense'),
        }))
        .sort((a, b) => a.dateObj - b.dateObj);

const cleanTransactions = computed(() => mapTransactions(transactionsData.value));
const cashflowTransactions = computed(() => mapTransactions(globalTransactionsData.value));

const incomeVsExpensesData = computed(() =>
    buildIncomeExpenseSeries(
        cleanTransactions.value,
        period.value,
        selectedYear.value,
        selectedMonth.value,
        selectedQuarter.value
    )
);

const cashFlow = computed(() => {
  if (import.meta.server || !cashflowTransactions.value.length) return {nodes: [], links: []};

  const nodes = [{id: 'center_budget', label: 'Mon Budget', type: 'budget'}];
  const links = [];
  const expenseCats = {};
  const incomeCats = {};

  cashflowTransactions.value.forEach(t => {
    const cat = t.categoryName === 'Budget' ? 'Budget (Cat)' : t.categoryName;

    if (t.typeStr === 'income' || t.typeTransactionsId === 1) {
      incomeCats[cat] = (incomeCats[cat] || 0) + t.amount;
    } else {
      expenseCats[cat] = (expenseCats[cat] || 0) + t.amount;
    }
  });

  Object.entries(incomeCats).forEach(([name, value]) => {
    const id = `${name}_in`;
    nodes.push({id, label: name, type: 'income'});
    links.push({source: id, target: 'center_budget', value});
  });

  Object.entries(expenseCats).forEach(([name, value]) => {
    const id = `${name}_out`;
    nodes.push({id, label: name, type: 'expense'});
    links.push({source: 'center_budget', target: id, value});
  });

  return {nodes, links};
});

const currentYearBalanceData = computed(() =>
    buildBalanceSeries(
        balanceData.value?.transactions || [],
        Number(balanceData.value?.initialBalance || 0),
        selectedYear.value
    )
);
</script>
<style>
.sankeyGraph {
  height: 100%;
  width: 100%;
  min-height: 100%;
}

.sankeyGraph svg {
  overflow: visible;
}

.sankeyGraph g rect {
  transition: opacity 0.2s ease;
}

.sankeyGraph path {
  opacity: 0.45;
  transition: opacity 0.3s ease;
}

html.dark .sankeyGraph path {
  opacity: 0.15 !important;
}

html.dark .sankeyGraph text {
  fill: #ffffff !important;
}

.sankeyGraph text {
  font-size: 10px;
  letter-spacing: 0.01em;
}

rect[height="0"],
rect[height^="0."],
rect:not([height]) {
  display: none !important;
}

g[class*="bar"] rect {
  stroke-width: 0 !important;
  rx: 4px;
}

@media (min-width: 640px) {
  .sankeyGraph text {
    font-size: 12px;
  }
}

html.dark {
  --vis-axis-grid-color: rgba(255, 255, 255, 0.05);
  --vis-axis-textColor: rgba(255, 255, 255, 0.5);
}
</style>
