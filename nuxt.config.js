export default defineNuxtConfig({
    compatibilityDate: "2026-03-05",
    devtools: {enabled: false},
    css: ["~/assets/css/styles.css"],
    modules: ["@nuxt/ui", "nuxt-auth-utils", "@nuxt/eslint", "shadcn-nuxt", "@vite-pwa/nuxt"],

    shadcn: {
        prefix: '',
        componentDir: './app/components/ui'
    },

    runtimeConfig: {
        appSecret: process.env.NUXT_APP_SECRET || '',
        databaseUrl: '',
        // Connexion bancaire (Enable Banking) — désactivée par défaut.
        bankSync: {
            enabled: process.env.NUXT_BANK_SYNC_ENABLED === 'true',
            // Surcharge optionnelle de l'API (mock de test), vide en production.
            apiBaseUrl: process.env.NUXT_BANK_SYNC_API_BASE_URL || '',
        },
        public: {
            // URL publique utilisée pour construire le callback Enable Banking.
            appUrl: process.env.NUXT_PUBLIC_APP_URL || '',
            // Le client a besoin du flag pour masquer l'UI sans appel réseau.
            bankSync: {
                enabled: process.env.NUXT_BANK_SYNC_ENABLED === 'true',
            },
            // Canal de feedback de la bêta (issue GitLab pré-remplie).
            bankFeedbackUrl: process.env.NUXT_PUBLIC_BANK_FEEDBACK_URL
                || 'https://gitlab.com/airgap-app/AirGap/-/issues/new?issuable_template=bank_beta',
            // Documentation de récupération 2FA (lien affiché sur /auth/2fa).
            docsUrl: process.env.NUXT_PUBLIC_DOCS_URL
                || 'https://gitlab.com/airgap-app/AirGap/-/blob/master/README.md#scripts-dexploitation',
            // Informations légales publiées sur /mentions-legales,
            // /confidentialite et /cgu. Valeurs vides par défaut : chaque
            // opérateur d'instance les renseigne via NUXT_PUBLIC_LEGAL_*.
            // Aucune donnée personnelle n'est codée en dur dans le dépôt.
            legal: {
                operator: '',
                address: '',
                email: '',
                host: '',
                hostCountry: '',
                publicationDirector: '',
                jurisdiction: '',
            },
        },
        // N'activer QUE derrière un reverse proxy de confiance (nginx/Traefik)
        // qui strip le X-Forwarded-For entrant. Sinon l'IP client reste lue
        // depuis le socket (non spoofable).
        trustProxyHeaders: process.env.TRUST_PROXY_HEADERS === 'true',
        rateLimit: {
            maxAttempts: Number(process.env.RATE_LIMIT_MAX_ATTEMPTS) || 5,
            lockoutMinutes: Number(process.env.RATE_LIMIT_LOCKOUT_MINUTES) || 15,
        },
        session: {
            maxAge: 60 * 60 * 24 * 30,
            cookie: {
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production',
                path: '/',
            },
        },
        ai: {
            enabled: (process.env.NUXT_AI_ENABLED ?? process.env.AI_ENABLED) !== 'false',
            // Aucun fallback public : le service n'est joignable qu'en interne.
            predictUrl: process.env.NUXT_AI_PREDICT_URL || process.env.AIRGAP_AI_PREDICT_URL || '',
            // Quota de prédictions par utilisateur, surchargeable au runtime
            // via NUXT_AI_PREDICT_MAX_ATTEMPTS / NUXT_AI_PREDICT_LOCKOUT_MINUTES.
            predictMaxAttempts: Number(process.env.NUXT_AI_PREDICT_MAX_ATTEMPTS) || 120,
            lockoutMinutes: Number(process.env.NUXT_AI_PREDICT_LOCKOUT_MINUTES) || 15,
        },
        oauth: {
            // À surcharger à l'exécution avec NUXT_OAUTH_GOOGLE_CLIENT_ID/SECRET
            // et NUXT_OAUTH_GITHUB_CLIENT_ID/SECRET. Ne jamais baker les secrets
            // OAuth dans l'image au build.
            google: {
                clientId: '',
                clientSecret: '',
            },
            github: {
                clientId: '',
                clientSecret: '',
            }
        }
    },

    vite: {
        resolve: {
            alias: {
                crypto: "node:crypto",
            },
        },
    },

    app: {
        head: {
            htmlAttrs: {
                lang: "fr",
            },
            meta: [
                {
                    name: "description",
                    content: "AirGap — gérez vos finances personnelles en local, chiffrées et sans bruit.",
                },
            ],
            bodyAttrs: {
                class: "font-sans",
            },
            script: [
                {
                    tagPosition: 'head',
                    innerHTML: "(function(){try{var h=document.documentElement;var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)h.classList.add('dark');var m={emerald:'classic',blue:'ocean',violet:'aurora',amber:'prune',rose:'aurora',earth:'prune'};var p=localStorage.getItem('palette');if(!p){var a=localStorage.getItem('accent');p=a?m[a]:null;}h.dataset.palette=p||'classic';var de=localStorage.getItem('density');if(de)h.dataset.density=de;var s=localStorage.getItem('sidebar');if(s==='collapsed')h.dataset.sidebar='collapsed';}catch(e){}})();",
                },
            ],
             link: [
                 { rel: "manifest", href: "/manifest.webmanifest" },
                 { rel: "icon", type: "image/png", sizes: "192x192", href: "/icons/icon-192x192.png" },
                 { rel: "icon", type: "image/png", sizes: "512x512", href: "/icons/icon-512x512.png" },
             ]
        }
    },

    pwa: {
        injectRegister: 'auto',
        registerType: 'autoUpdate',
         client: {
            installPrompt: true,
         },
         manifest: {
            "name": "AirGap",
            "short_name": "AirGap",
            "description": "AirGap was born from a simple desire: to enable sound and tamper-proof money management. Thanks to a local and encrypted architecture, you alone retain total control over your finances.",
            "lang": "fr",
            "start_url": "/",
            "display": "standalone",
            "icons": [
                {
                "src": "icons/icon-192x192.png",
                "sizes": "192x192",
                "type": "image/png"
                },
                {
                "src": "icons/icon-512x512.png",
                "sizes": "512x512",
                "type": "image/png"
                }
            ],
                "background_color": "#0f172b",
                "theme_color": "#16a34a"
         },
         generateSW: {
            navigateFallback: '/',
            // Ne jamais servir l'application pour un callback API : le PSD2
            // doit atteindre le serveur, même PWA installée.
            navigateFallbackDenylist: [/^\/api\//],
         },
         devOptions: {
            enabled: false,
                type: 'module',
            }
         },

    nitro: {
        // Tâche `bank:sync` (server/tasks/bank/sync.ts). Le déclenchement
        // horaire laisse le service appliquer l'intervalle minimal de 6 h :
        // un cron fixe `0 */6` serait décalé de 12 h après une synchro manuelle.
        experimental: {
            tasks: true
        },
        scheduledTasks: {
            '0 * * * *': ['bank:sync']
        },
        replace: {
            'typeof window': '`undefined`',
        }
    }
});