import {pgEnum} from "drizzle-orm/pg-core";

export const typeTransactionEnum = pgEnum("typeTransactionEnum", [
    "depense",
    "revenu",
    "non_categorise",
    "transfert",
]);

export const transferDirectionEnum = pgEnum("transferDirectionEnum", [
    "out",
    "in",
]);

export type TransactionType = (typeof typeTransactionEnum.enumValues)[number];
