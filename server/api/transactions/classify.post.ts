import {defineEventHandler} from 'h3';
import {z} from 'zod';
import {eq, isNull, or} from 'drizzle-orm';
import {db} from "#server/db";
import {categories} from "~~/drizzle/schema";
import {requireAuth} from "#server/utils/auth";
import {assertCategoriesOwnership} from "#server/utils/categories";
import {enforceRateLimit} from "#server/utils/rateLimit";
import {mapWithConcurrency} from "#server/utils/concurrency";
import {resolveCategoryId} from "#server/utils/categoryMatching";
import type {CategoryCandidate} from "#server/utils/categoryMatching";
import { useRuntimeConfig } from '#imports';

const getAiPredictUrl = () => {
    const config = useRuntimeConfig();
    return config.ai?.predictUrl || process.env.AIRGAP_AI_PREDICT_URL || '';
};

const classifySchema = z.object({
    transactions: z.array(z.object({
        description: z.string().trim().max(1000).optional(),
        amount: z.union([z.number().finite(), z.string().max(64)]).optional(),
        selectedCategoryId: z.string().uuid().nullable().optional(),
        typeTransaction: z.enum(["depense", "revenu", "non_categorise"]).optional()
    }).passthrough()).min(1).max(500, "Trop de transactions à classer")
});

type TransactionToClassify = z.infer<typeof classifySchema>['transactions'][number];

type PendingLookup = {
    description: string;
    amount: number;
    typeTransaction: 'depense' | 'revenu' | 'non_categorise';
};

const AI_UNAVAILABLE = Symbol('ai-unavailable');
type PredictionResult = string | null | typeof AI_UNAVAILABLE;

/**
 * Nombre maximal de libellés uniques envoyés à l'IA par requête. Au-delà, les
 * lignes sont laissées en « non catégorisé » : un import massif ne doit pas
 * dépendre d'un service externe.
 */
const MAX_AI_LOOKUPS = 200;

const buildLookupKey = (description: string, amount: number) =>
    `${description.toLowerCase()}|${amount >= 0 ? 'in' : 'out'}`;

const predictCategory = async (predictUrl: string, description: string, amount: number): Promise<PredictionResult> => {
    try {
        const response = await fetch(predictUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                libelle: description,
                montant: amount
            }),
            signal: AbortSignal.timeout(5_000)
        });

        const text = await response.text();

        if (text.length > 20_000) {
            console.warn('Réponse IA trop volumineuse pour la transaction CSV');
            return AI_UNAVAILABLE;
        }

        if (!response.ok) {
            console.warn('Erreur IA pour la transaction CSV:', response.status);
            return AI_UNAVAILABLE;
        }

        const payload = text ? JSON.parse(text) : {};
        const predictedCategory = payload?.categorie || payload?.category || payload?.categoryName || payload?.nomCategorie;

        return predictedCategory ? String(predictedCategory) : null;
    } catch (error) {
        console.warn('Prédiction IA indisponible pour la transaction CSV:', error);
        return AI_UNAVAILABLE;
    }
};

const loadAvailableCategories = async (userId: string): Promise<CategoryCandidate[]> => {
    return db.select({
        id: categories.id,
        name: categories.name,
        typeTransaction: categories.typeTransaction
    })
        .from(categories)
        .where(or(eq(categories.userId, userId), isNull(categories.userId)));
};

/**
 * Classe les transactions en un minimum d'appels IA : une requête par libellé
 * unique (et non par ligne), avec arrêt immédiat si le service tombe.
 */
const classifyWithAi = async (transactions: TransactionToClassify[], userId: string) => {
    const predictUrl = getAiPredictUrl();
    if (!predictUrl) {
        console.warn('Service IA non configuré : classement IA ignoré.');
        return transactions.map((transaction) => ({
            ...transaction,
            typeTransaction: transaction.typeTransaction || (Number(transaction.amount ?? 0) >= 0 ? 'revenu' : 'depense'),
            selectedCategoryId: transaction.selectedCategoryId ?? null,
            status: 'ready' as const
        }));
    }

    const availableCategories = await loadAvailableCategories(userId);

    const pending = new Map<string, PendingLookup>();
    for (const transaction of transactions) {
        if (transaction.selectedCategoryId) continue;

        const description = String(transaction.description || '').trim();
        if (!description) continue;

        const amount = Number(transaction.amount ?? 0);
        const typeTransaction = transaction.typeTransaction || (amount >= 0 ? 'revenu' : 'depense');
        const key = buildLookupKey(description, amount);

        if (!pending.has(key)) {
            pending.set(key, { description, amount, typeTransaction });
        }
    }

    const lookups = [...pending.entries()].slice(0, MAX_AI_LOOKUPS);
    const resolvedCategories = new Map<string, string>();
    let aiUnavailable = false;

    await mapWithConcurrency(lookups, 3, async ([key, lookup]) => {
        if (aiUnavailable) return;

        const prediction = await predictCategory(predictUrl, lookup.description, lookup.amount);

        if (prediction === AI_UNAVAILABLE) {
            aiUnavailable = true;
            return;
        }

        if (!prediction) return;

        const categoryId = resolveCategoryId(prediction, lookup.typeTransaction, availableCategories);
        if (categoryId) {
            resolvedCategories.set(key, categoryId);
        }
    });

    return transactions.map((transaction) => {
        if (transaction.selectedCategoryId) {
            return { ...transaction, status: 'ready' as const };
        }

        const description = String(transaction.description || '').trim();
        const amount = Number(transaction.amount ?? 0);
        const typeTransaction = transaction.typeTransaction || (amount >= 0 ? 'revenu' : 'depense');
        const categoryId = description
            ? resolvedCategories.get(buildLookupKey(description, amount))
            : undefined;

        if (categoryId) {
            return { ...transaction, selectedCategoryId: categoryId, status: 'ready' as const };
        }

        return {
            ...transaction,
            typeTransaction,
            selectedCategoryId: transaction.selectedCategoryId ?? null,
            status: 'ready' as const
        };
    });
};

export default defineEventHandler(async (event) => {
    const user = await requireAuth(event);

    await enforceRateLimit('classify', user.id, 60, event)

    const result = await readValidatedBody(event, (body) => classifySchema.safeParse(body));

    if (!result.success) {
        throw createError({statusCode: 400, message: 'Données invalides'});
    }

    const {transactions} = result.data;

    await assertCategoriesOwnership(
        transactions
            .map(transaction => transaction.selectedCategoryId)
            .filter((categoryId): categoryId is string => Boolean(categoryId)),
        user.id
    )

    const config = useRuntimeConfig()
    const aiEnabled = config.ai?.enabled !== false

    if (!aiEnabled) {
        return {
            transactions: transactions.map((tx) => ({
                ...tx,
                typeTransaction: tx.typeTransaction || (Number(tx.amount ?? 0) >= 0 ? 'revenu' : 'depense'),
                selectedCategoryId: tx.selectedCategoryId ?? null,
                status: 'ready' as const
            })),
            aiEnabled: false
        }
    }

    return {
        transactions: await classifyWithAi(transactions, user.id),
        aiEnabled: true
    };
});
