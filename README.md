# lease-auto.fr

Nouveau site de Lease Auto (cahier des charges : [CDC-LEA1](Cahier_des_charges_CDC-LEA1_Lease_Auto.md)).

**Stack :** Next.js 15.4 · Payload CMS 3.91 · PostgreSQL · Auth0 · hébergement Vercel.
Design : structure et composants inspirés de Finarent, aux couleurs de Lease Auto.

> Versions bloquées volontairement :
> - Payload ≥ 3.92 exige Node ≥ 22.23, et Payload n'accepte pas Next 15.5. Pour passer à Payload 3.92+, mettre Node à jour (22.23+ ou 24.22+).
> - Tailwind 4.3.3 exactement : la 4.3.4 dépend de `magic-string` 1.x (ESM seul), que Next 15.4 ne sait pas charger.

## Démarrer en local

```bash
docker compose up -d          # PostgreSQL sur le port 5433
cp .env.example .env          # puis remplir PAYLOAD_SECRET et AUTH0_*
pnpm install
pnpm dev                      # http://localhost:3000, admin sur /admin
pnpm create-admin vous@exemple.fr "Prénom Nom"   # premier administrateur
pnpm seed:demo                # facultatif : 4 annonces, FAQ et taux de démonstration
```

`seed:demo` sert à présenter les maquettes. Les annonces (photos Pexels) et les taux sont **fictifs** : à supprimer et remplacer par le vrai stock et les taux des partenaires avant la mise en ligne. Aucun avis client n'est créé : la section avis reste masquée tant qu'il n'y a pas de vrais avis Google.

En développement, Payload crée et met à jour les tables tout seul. Avant la mise en production, générer les migrations (`pnpm payload migrate:create`).

## Connexion à l'administration (Auth0)

- **Auth0 gère l'identité** : connexion, mot de passe oublié, double authentification.
- **Payload gère les rôles** (`admin` ou `commercial`) dans la collection Utilisateurs. C'est la seule source de vérité.
- Pour donner un accès : créer l'utilisateur dans l'admin avec son e-mail. Un compte Auth0 dont l'e-mail n'existe pas dans Payload est renvoyé vers `/acces-refuse`.
- Pour retirer un accès : cocher « Accès désactivé ».

Configuration Auth0 (Applications → *Regular Web Application*) :

| Réglage | Valeurs |
|---|---|
| Allowed Callback URLs | `http://localhost:3000/auth/callback, https://lease-auto.vercel.app/auth/callback, https://www.lease-auto.fr/auth/callback, https://lease-auto.fr/auth/callback` |
| Allowed Logout URLs | `http://localhost:3000, https://lease-auto.vercel.app, https://www.lease-auto.fr, https://lease-auto.fr` |
| Allowed Web Origins | `http://localhost:3000, https://lease-auto.vercel.app, https://www.lease-auto.fr, https://lease-auto.fr` |

Désactiver l'inscription publique (Authentication → Database → *Disable Sign Ups*) : les comptes sont créés sur invitation.

**Passage au vrai domaine :** le code accepte déjà `lease-auto.vercel.app`, `www.lease-auto.fr` et `lease-auto.fr` (`src/lib/auth0.ts`) : la connexion revient toujours sur le domaine d'où elle part. Il suffit que ces adresses figurent dans Auth0 (tableau ci-dessus). Au branchement du domaine, passer `NEXT_PUBLIC_SERVER_URL` et `APP_BASE_URL` à `https://www.lease-auto.fr` sur Vercel, puis redéployer. L'ancienne adresse `vercel.app` continue de fonctionner.

Le SDK est `@auth0/nextjs-auth0` v4. Les routes sont `/auth/*`, pas `/api/auth/*` comme sur Finarent (v3).

## Hébergement (Clever Cloud)

Application **Node.js**, région Paris. Le code est prêt (construction `scripts/build.sh`, tâche quotidienne `clevercloud/cron.json`). Variables à définir dans l'application :

| Variable | Valeur |
|---|---|
| `CC_NODE_VERSION` | `22` (Payload 3.91 ; la version par défaut de Clever Cloud est plus récente) |
| `CC_NODE_BUILD_TOOL` | `pnpm` |
| `CC_NODE_DEV_DEPENDENCIES` | `install` (la construction a besoin des dépendances de développement) |
| `CC_POST_BUILD_HOOK` | `sh scripts/build.sh` (migrations de la base puis `next build`) |
| `CC_RUN_COMMAND` | `pnpm start` (Next écoute le port `PORT` fourni par Clever Cloud) |
| `CC_CACHE_DEPENDENCIES` | `true` |
| `CC_HEALTH_CHECK_PATH` | `/` |
| `DATABASE_URL`, `PAYLOAD_SECRET`, `AUTH0_*`, `CRON_SECRET`, `EMAIL_FROM`, `RESEND_API_KEY` | mêmes rôles que sur Vercel |
| `NEXT_PUBLIC_SERVER_URL`, `APP_BASE_URL` | adresse publique du site (`https://<app>.cleverapps.io`, puis `https://www.lease-auto.fr`) |

- La construction demande beaucoup de mémoire : activer une **instance de build dédiée** de taille XL dans la console Clever Cloud.
- Fichiers (photos, justificatifs) : dans le **Cellar** dès que l'add-on est relié à l'application (variables `CELLAR_ADDON_*` automatiques). Photos dans le bucket `leasecelar`, justificatifs dans `leasecelar-justificatifs` (privé, servis par le site après contrôle d'accès). Noms modifiables par `CELLAR_BUCKET_MEDIA` / `CELLAR_BUCKET_DOCUMENTS`. Sans Cellar ni Blob, les fichiers sont rangés dans la base.
- Copier les fichiers d'une base vers le Cellar (relançable) : `DATABASE_URL=<base> pnpm payload run src/scripts/files-to-cellar.ts`.
- Base : add-on PostgreSQL 18 relié à l'application, `DATABASE_URL` = `POSTGRESQL_ADDON_URI`.
- Référencement : le site reste en `noindex` tant que `NEXT_PUBLIC_SERVER_URL` n'est pas sur lease-auto.fr.
- Auth0 : ajouter l'adresse `https://<app>.cleverapps.io` (et `/auth/callback`) dans l'application Auth0, comme les autres domaines ci-dessus.

## Organisation

| Dossier | Contenu |
|---|---|
| `src/collections` | Véhicules, Marques/Modèles, Demandes, Justificatifs, Rendez-vous, Abonnés, Avis, FAQ, Articles, Pages locales, Images, Utilisateurs |
| `src/globals` | Page d'accueil, Réglages (coordonnées, taux, délais, mentions légales), Créneaux de rendez-vous |
| `src/access` | Règles d'accès admin / commercial / public |
| `src/auth` | Stratégie de connexion Auth0 pour Payload |
| `src/lib/finance.ts` | Calcul des mensualités LOA / LLD / crédit (admin et simulateur) |
| `src/lib/representative-example.ts` | Exemple représentatif légal, calculé avec les mêmes taux que les mensualités affichées |
| `src/components` | Header, pied de page, boutons de contact, carte véhicule, sections de l'accueil |
| `src/app/(frontend)/styles.css` | Charte Lease Auto (marine #0D2449, rouge #DE1D22) sur la base des composants Finarent |
| `ressources/ancien-site` | Images et textes récupérés de l'ancien site |

Les justificatifs clients sont stockés hors de `public/` (`private/documents`) et ne sont servis qu'à l'équipe connectée.

## Tests

```bash
pnpm test:int    # tests unitaires (calcul des mensualités)
pnpm test:e2e    # tests navigateur (Playwright)
```
