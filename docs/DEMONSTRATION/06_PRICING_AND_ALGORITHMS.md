# 06 — Scénarios de Démonstration : Moteur de Tarification Dynamique & Algorithmes

Ce guide couvre de manière rigoureuse et scientifiquement honnête la **Partie 5** (Moteur de tarification dynamique avec exemples chiffrés contrôlés) et la **Partie 7** (Analyse prédictive, maintenance prédictive, intelligence prix, géolocalisation et surveillance opérationnelle) : scénarios **`DEMO-063` à `DEMO-073`**.

> [!IMPORTANT]
> **Positionnement scientifique honnête devant le professeur :**
> Le code source de LUXUAR ne contient **aucun modèle d'apprentissage automatique (Machine Learning / Deep Learning) entraîné hors ligne ou en ligne**. Tous les algorithmes implémentés relèvent exclusivement :
> 1. De **moteurs de règles déterministes** (multiplicateurs bornés, seuils kilométriques/temporels, matrice de risques) ;
> 2. De **statistiques classiques** (lissage exponentiel EWMA $\alpha = 0{,}22$, régression linéaire par moindres carrés OLS, rétrécissement bayésien empirique $k = 3$, Z-score pair et élasticité-prix constante).
> Ne présentez jamais ces calculs comme du Machine Learning ou de l'IA neuronale : mettez plutôt en avant leur **déterminisme, auditabilité mathématique et robustesse sans boîte noire** (ce que les jurys d'ingénierie logicielle apprécient particulièrement).

---

## Partie 5 — Moteur de Tarification Dynamique (`DynamicPricingService`)

### Formule exacte vérifiée dans `backend/src/pricing/dynamic-pricing.service.ts`

Pour chaque jour $j \in \{1, \dots, N\}$ d'une location :
1. **Tarif journalier de base $P_{\text{catalogue}}$** : issu de `vehicles.daily_price` (ou d'une règle scopée active approuvée dans `platform_settings.approved_pricing_rules` pour cette plaque et plage de dates, plafonnée à $\pm 50\%$ et bornée à `[50 €, 50 000 €]`).
2. **Produit des 4 facteurs journaliers $M_j$** :
   - **Catégorie ($F_{\text{cat}}$)** : `Hypercar` / `Supercar` = **`1.10`** (+10%), `Sport` / `Convertible` / `Grand Tourer` / `SUV` = **`1.05`** (+5%), `Electric` = **`1.02`** (+2%), autres = **`1.00`**.
   - **Saisonnalité ($F_{\text{saison}}$)** :
     - Haute pointe hiver (`20 déc – 5 jan`) = **`1.20`** (+20%)
     - Haute saison été (`15 juin – 15 sept`) = **`1.15`** (+15%)
     - Moyenne saison (`1 avr – 14 juin` & `16 sept – 31 oct`) = **`1.05`** (+5%)
     - Basse saison (`6 jan – 31 mar` & `1 nov – 19 déc`) = **`0.90`** (-10%)
   - **Jour de semaine / Week-end ($F_{\text{wknd}}$)** : Vendredi ou Samedi = **`1.12`** (+12%), Dimanche = **`1.08`** (+8%), Lundi–Jeudi = **`1.00`**.
   - **Pression de Demande ($F_{\text{dem}}$)** *(activée uniquement si la catégorie a $\ge 2$ véhicules actifs et $\ge 3$ réservations sur les 90 derniers jours)* :
     - Utilisation catégorie $\ge 90\%$ $\rightarrow$ **`1.15`** (+15%)
     - Utilisation catégorie $\ge 75\%$ $\rightarrow$ **`1.10`** (+10%)
     - Utilisation catégorie $\le 20\%$ (et flotte catégorie $\ge 3$) $\rightarrow$ **`0.95`** (-5%)
     - Sinon $\rightarrow$ **`1.00`**.
3. **Plafonnement journalier strict (Anti-explosion)** :
   $$M_j^{\text{clamp}} = \min\!\big(1.45,\; \max(0.75,\; F_{\text{cat}} \times F_{\text{saison}} \times F_{\text{wknd}} \times F_{\text{dem}})\big)$$
4. **Moyenne effective & Base location** :
   $$P_{\text{eff}} = \operatorname{round}\!\left(\frac{\sum_{j=1}^{N} P_{\text{catalogue}} \times M_j^{\text{clamp}}}{N}\right), \qquad \text{Base} = P_{\text{eff}} \times N$$
5. **Remises cumulées** (plafonnées à `Base + Extras`) :
   - **Remise durée ($R_{\text{durée}}$)** appliquée sur $\text{Base}$ : $\ge 30\text{j} \to -20\%$, $\ge 14\text{j} \to -15\%$, $\ge 7\text{j} \to -10\%$, $\ge 3\text{j} \to -5\%$, $1\text{–}2\text{j} \to 0\%$.
   - **Code promo ($R_{\text{promo}}$)** appliquée sur $(\text{Base} + \text{Extras})$.

---

### DEMO-063
**Scenario ID:** DEMO-063
**Functionality:** Tarif standard vs Tarification dynamique (Toggle Admin) & Règles scopées par véhicule
**Objective:** Montrer la différence immédiate entre le tarif statique catalogue et le tarif calculé par le moteur dynamique.
**Prerequisites:** Véhicule actif (ex. *Aston Martin DB12* dont `daily_price` catalogue est connu, ex. `1 000 €`). Admin prêt dans un 2e onglet sur `/admin/pricing`.
**Interface:** Onglet 1 Client (`/vehicles/[id]/reserve`) + Onglet 2 Admin (`/admin/pricing`).
**Step-by-step actions:**
1. Dans `/admin/pricing`, vérifier d'abord que le moteur dynamique est **OFF** (ou le basculer OFF temporairement), puis sur `/vehicles/[id]/reserve`, choisir une période de **2 jours en semaine** (ex. mardi -> jeudi).
2. Observer dans `BookingPriceSummary` : prix = `2 × P_catalogue` brut, **sans** badge `Dynamic Seasonal & Calendar Pricing Applied`.
3. Basculer le switch maître sur **ACTIVE** dans `/admin/pricing` (confirmation MFA) et re-déclencher le calcul dans l'onglet Client (en changeant/re-cliquant l'heure de retour).
4. Observer l'apparition du badge animé **`Dynamic Seasonal & Calendar Pricing Applied`** et des sous-lignes détaillant chaque facteur (`Category`, `Seasonality`, `Weekend`, `Demand Pressure`) + vérifier si le véhicule possède une règle scopée (`LC-0026`, `LC-0049`, `LC-0051`).
**Expected result:** En mode OFF, tarification catalogue linéaire stricte ; en mode ON, application transparente ligne par ligne de chaque ajustement dans la table de prix.
**Professor explanation:** "When our dynamic pricing engine is turned off, customers pay the flat catalog rate. When activated, the backend evaluates category, season, weekend, demand pressure, and any approved plate-specific override, exposing every multiplier transparently in the price summary."
**Technical explanation:** `DynamicPricingService.calculate` lit `dynamic_pricing_enabled` et `approved_pricing_rules` depuis `platform_settings` (aucun cache obsolète) et retourne l'objet `dynamicPricing` dans `POST /api/premium/quote`.
**Verification:** Inspecter le payload JSON de `POST /api/premium/quote` dans DevTools : `dynamicPricing.enabled` passe de `false` à `true`.
**Alternative scenario:** Si une règle scopée existe pour la plaque (ex. `LC-0026`), `P_catalogue` est remplacé par le prix approuvé avant l'application des multiplicateurs (ou selon règle scopée datée).
**Estimated duration:** 2 min 30
**Recovery procedure:** Laisser Dynamic Pricing sur **ACTIVE** pour les scénarios suivants.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dynamic-pricing.service.spec.ts`, `admin-pricing.spec.ts`)

---

### DEMO-064
**Scenario ID:** DEMO-064
**Functionality:** Effet Saisonnier, Week-end & Plafonnement `[0.75x, 1.45x]`
**Objective:** Prouver avec deux dates contrôlées pourquoi un week-end de juillet/Noël est majoré jusqu'au plafond `+45%` tandis qu'un mardi de novembre bénéficie de `-10%` basse saison.
**Prerequisites:** Moteur dynamique **ON**, véhicule de catégorie `Supercar` ou `Hypercar` (`+10%`).
**Interface:** Navigateur Client (`/vehicles/[id]/reserve` ou appels `POST /api/premium/quote`).
**Step-by-step actions:**
1. **Cas A (Basse saison en semaine) :** Sélectionner **2 jours en novembre ou février** du lundi au mercredi (ex. Lundi 10:00 -> Mercredi 10:00). Expliquer le calcul pour une `Supercar` : $1.10 \times 0.90 \text{ (basse saison)} \times 1.00 \text{ (semaine)} = 0.99$ (soit $-1\%$). Sur une catégorie standard ($1.00$), facteur $= 0.90$ ($-10\%$).
2. **Cas B (Haute pointe Noël / Été + Week-end) :** Changer les dates pour un **Vendredi -> Dimanche en été (juillet/août)** ou entre le **20 déc et 5 jan**.
   - Exemple en juillet/août pour une Supercar (`1.10`), Vendredi/Samedi (`1.12`), Été (`1.15`) sans pression demande (`1.00`) : facteur brut $= 1.10 \times 1.15 \times 1.12 = 1.4168$ (+41.7%).
   - Avec Pression Demande $\ge 90\%$ (`1.15`) : $1.4168 \times 1.15 = 1.629$, immédiatement écrêté par le plafond strict **`1.45`** (+45% max) !
3. Observer sur l'écran les lignes `↳ Category`, `↳ Seasonality`, `↳ Weekend` et le montant recalculé instantanément.
**Expected result:** Facteur final toujours contenu dans `[0.75, 1.45]`, protégeant le client contre une superposition excessive des surcharges.
**Professor explanation:** "Notice how choosing a winter weekday reduces the seasonal factor to 0.90, while a summer weekend on a Supercar combines category, season, and weekend multipliers—yet is strictly capped at 1.45x so rates can never spike unfairly."
**Technical explanation:** Implémenté dans `DynamicPricingService.getDayFactorBreakdown()` et vérifié par `dynamic-pricing.service.spec.ts` (tests sur les bornes de dates et clamping `[0.75, 1.45]`).
**Verification:** Comparer le quotient `effectiveDailyPrice / baseCatalogDailyPrice` affiché : il ne dépasse jamais `1.45` ni ne descend sous `0.75`.
**Alternative scenario:** Choisir une location à cheval entre Jeudi (semaine `1.00`) et Samedi (`1.12`) : le système calcule le tarif jour par jour et prend la moyenne exacte arrondie (`effectiveDailyPriceCents`).
**Estimated duration:** 2 min 30
**Recovery procedure:** Réinitialiser les dates sur le calendrier.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dynamic-pricing.service.spec.ts`)

---

### DEMO-065
**Scenario ID:** DEMO-065
**Functionality:** Remises progressives de durée, Services additionnels & Code Promo cumulés
**Objective:** Démontrer les paliers de remise longue durée (-5%, -10%, -15%, -20%), le calcul mixte des extras (par jour vs forfait) et l'application du code promo `WELCOME10`.
**Prerequisites:** Sur `/vehicles/[id]/reserve`, moteur dynamique **ON**.
**Interface:** Navigateur Client (`/vehicles/[id]/reserve`).
**Step-by-step actions:**
1. Sélectionner **2 jours** : montrer qu'aucune ligne `Duration Privilege` n'apparaît (`0%`).
2. Étendre à **3 jours** puis **7 jours** : observer l'apparition instantanée de **`Duration Privilege (5% off)`** à 3j, puis **`10% off`** à 7j (et expliquer les paliers `14j = 15%`, `30j = 20%`).
3. À l'étape 4, cocher **`Additional Approved Driver` (`15 €/day` × 7j = `105 €`)** et **`Track Telemetry & Navigation Suite` (`15 € once` = `15 €`)** pour illustrer la différence entre option journalière et forfaitaire.
4. À l'étape 5, saisir **`WELCOME10`** (10% de réduction sur `baseAmount + extras`) et montrer la mise à jour du sous-total et du total final (note : le code promo et la remise durée s'additionnent tout en étant strictement plafonnés à `baseAmount + extraTotal` pour ne jamais rendre un total négatif).
**Expected result:** Ventilation mathématique exacte ligne par ligne dans `BookingPriceSummary`, calculée côté serveur uniquement.
**Professor explanation:** "Our engine rewards longer rentals automatically with tiered duration discounts from 5% at three days up to 20% for monthly bookings, cleanly separates per-day from one-time extras, and caps total stacked discounts so the price can never drop below zero."
**Technical explanation:** `DynamicPricingService.getDurationDiscount()` + `PremiumService.quote()` (`premium_extras`, `premium_promotions`). La caution (`securityDeposit`) reste hors remise et affichée à part.
**Verification:** Vérifier que `totalAmount = baseAmount + extraTotal - discountAmount` et que le dépôt `depositAmount` reste inchangé.
**Alternative scenario:** Saisir un code promo expiré ou inexistant (ex. `EXPIRED99`) : erreur `Promotion code is invalid or expired` retournée par `/api/premium/quote`.
**Estimated duration:** 2 min 30
**Recovery procedure:** Vider le champ promo et décocher les extras.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dynamic-pricing.service.spec.ts`, `premium.service.spec.ts`)

---

## Partie 7 — Algorithmes Avancés & Intelligence Opérationnelle (`DEMO-066` à `DEMO-073`)

> Pour chaque algorithme ci-dessous, les **8 rubriques obligatoires** de la Section 3 (Partie 7) sont intégrées au format standard `DEMO-XXX` afin de satisfaire les deux exigences à la fois.

### DEMO-066
**Scenario ID:** DEMO-066
**Functionality:** Algorithme 1 — Pression de Demande temps réel par catégorie (`getDemandPressureFactor`)
**Objective:** Démontrer comment le moteur ajuste le tarif selon l'occupation actuelle de la catégorie tout en neutralisant les faux signaux sur petits échantillons.
**Prerequisites:** Au moins 2 véhicules actifs dans une catégorie et historique 90j (ou présentation via tests unitaires `dynamic-pricing.service.spec.ts`).
**Interface:** Terminal (`vitest`) + `/admin/pricing` (KPI `Utilization`).
**Step-by-step actions:**
1. Présenter les **8 caractéristiques techniques** :
   - *(1) Objectif :* Moduler le tarif journalier selon la tension réelle de flotte dans la catégorie du véhicule.
   - *(2) Données d'entrée :* Nombre de véhicules actifs dans la catégorie (`fleetSize`), nombre de réservations sur 90 jours (`recentBookings90d`), nombre de véhicules occupés sur la période demandée (`utilization`).
   - *(3) Logique de traitement (Règles déterministes à seuil + garde-fou échantillon) :* Si `fleetSize < 2` ou `recentBookings90d < 3`, facteur = **`1.00`** (protection anti-bruit statistique). Sinon : utilisation $\ge 0.90 \to 1.15$, $\ge 0.75 \to 1.10$, $\le 0.20$ (si `fleetSize >= 3`) $\to 0.95$, sinon `1.00`. En cas d'erreur de télémétrie DB, repli gracieux silencieux à `1.00` sans bloquer la vente.
   - *(4) Sortie attendue :* Multiplicateur `demandFactor ∈ {0.95, 1.00, 1.10, 1.15}` et libellé d'ajustement.
2. Lancer en terminal : `cd backend; npx vitest run src/pricing/dynamic-pricing.service.spec.ts` (`20 tests passed`) montrant notamment le repli gracieux (`Demand telemetry calculation bypassed safely`) et les seuils d'utilisation.
3. *(5–6) Scénario reproductible & UI :* Visible dans l'étape 7 (`Your price`) quand une catégorie atteint $\ge 75\%$ d'occupation et dans les cartes `Utilization` de `/admin/pricing`.
4. *(8) Service & Tables :* `DynamicPricingService` (`backend/src/pricing/dynamic-pricing.service.ts`) interrogeant `vehicles` et `reservations`.
**Expected result:** Validation des 20 tests unitaires couvrant chaque seuil et la tolérance aux pannes.
**Professor explanation:** *(7) Explication simple :* "Our real-time demand factor checks fleet utilization inside the vehicle's category. To avoid unstable prices on rare cars, it stays neutral at 1.0x unless the category has at least two active cars and three bookings over the last 90 days."
**Technical explanation:** Voir points (2), (3) et (8) ci-dessus. Algorithme **déterministe à seuils**, sans Machine Learning.
**Verification:** Résultat `20 passed` de `dynamic-pricing.service.spec.ts`.
**Alternative scenario:** Si la requête de télémétrie échoue, un `WARN` est loggé et la réservation reste facturée sans blocage (`1.00x`).
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dynamic-pricing.service.spec.ts`)

---

### DEMO-067
**Scenario ID:** DEMO-067
**Functionality:** Algorithme 2 — Prévision statistique de la demande (`EWMA + OLS + Saisonnalité`)
**Objective:** Présenter l'algorithme de prévision des volumes de réservation futurs affiché sur `/admin/pricing`.
**Prerequisites:** `predictiveAnalyticsEnabled = true` dans `/admin/settings` ; page `/admin/pricing` ouverte.
**Interface:** Navigateur (`/admin/pricing`) + Terminal (`pricing-demand-intelligence.spec.ts`).
**Step-by-step actions:**
1. Ouvrir `/admin/pricing` et montrer le graphique **Demand Forecast** et le KPI **Expected Demand** (`predictedBookingVolume` + fourchette `min–max` + `confidenceLevel`).
2. Exposer les **8 éléments** au professeur :
   - *(1) Objectif :* Estimer le volume futur de réservations par horizon (`7j`, `30j`, `90j`) avec intervalle d'incertitude.
   - *(2) Entrées :* Séries historiques hebdomadaires/mensuelles de `reservations` (volumes confirmés/actifs/complétés).
   - *(3) Logique de traitement (Statistiques classiques, ZÉRO ML) :*
     1. **EWMA** (moyenne mobile exponentiellement pondérée) avec facteur de lissage **$\alpha = 0{,}22$** donnant plus de poids aux périodes récentes ;
     2. **Régression linéaire par moindres carrés (OLS)** calculant la pente de tendance (*slope*) sur la fenêtre historique ;
     3. Application d'un **indice saisonnier mensuel** et calcul d'un **intervalle de confiance élargi par $\sqrt{\text{horizonDays}}$** (et niveau de confiance `low` / `moderate` / `high` selon l'historique disponible).
   - *(4) Sortie :* `predictedBookingVolume`, `predictedRange: { min, max }`, `confidenceLevel`, série prévisionnelle pour graphe SVG.
   - *(5–6) Scénario reproductible & UI :* Basculer l'horizon ou inspecter les points du graphique sur `/admin/pricing`, ou lancer `cd backend; npx vitest run src/dashboard/pricing-demand-intelligence.spec.ts` (`9 tests passed`).
   - *(8) Service & Tables :* `PricingDemandIntelligenceService` + `pricing-demand.analytics.ts` lisant `reservations`, `vehicles`, `categories`, `platform_settings`.
**Expected result:** Prévisions bornées et explicables même avec un historique modeste (`Confidence: Low/Moderate/High`).
**Professor explanation:** *(7) Explication simple :* "Our demand forecasting is pure classical statistics—not a black-box neural network. It combines Exponentially Weighted Moving Averages with alpha 0.22, ordinary least-squares trend slope, seasonal indexes, and square-root horizon uncertainty bounds."
**Technical explanation:** `backend/src/dashboard/pricing-demand.analytics.ts` et `pricing-demand-intelligence.service.ts`.
**Verification:** Résultat vert de `pricing-demand-intelligence.spec.ts`.
**Alternative scenario:** Si `predictiveAnalyticsEnabled` est désactivé dans `/admin/settings`, l'accès/calcul prédictif reflète cet état.
**Estimated duration:** 2 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`pricing-demand-intelligence.spec.ts`)

---

### DEMO-068
**Scenario ID:** DEMO-068
**Functionality:** Algorithme 3 — Scoring Intelligent des Recommandations Prix (6 signaux + Bayésien Empirique)
**Objective:** Expliquer comment le système classe les véhicules méritant une hausse ou baisse tarifaire dans `/admin/pricing`.
**Prerequisites:** Page `/admin/pricing` ouverte (cartes Recommandations).
**Interface:** Navigateur (`/admin/pricing`).
**Step-by-step actions:**
1. Montrer une ou deux cartes sous **Pricing Recommendations** sur `/admin/pricing` et cliquer pour voir la justification (`evidence`, `confidenceScore`, fourchette `suggestedPriceMin`–`suggestedPriceMax`).
2. Détail complet en **8 points** :
   - *(1) Objectif :* Identifier les véhicules sur-demandés ou sous-utilisés et recommander un ajustement tarifaire justifié.
   - *(2) Entrées :* Taux d'occupation du véhicule et de ses pairs de catégorie, taux de conversion devis -> réservation, prix relatif vs pairs de catégorie, réservations à venir (*forward pipeline*), saisonnalité, et favoris/avis (`favorite_vehicles`, `vehicle_reviews`).
   - *(3) Logique de traitement (Modèle additif pondéré + Rétrécissement Bayésien Empirique, ZÉRO ML) :*
     Score composite sur **6 signaux pondérés** :
     - **30%** Occupation réelle avec **rétrécissement bayésien empirique ($k = 3$)** lissant un véhicule peu loué vers la moyenne de sa catégorie : $\hat{u} = \frac{n \cdot u + k \cdot \bar{u}_{\text{cat}}}{n + k}$ ;
     - **22%** Taux de conversion ;
     - **18%** Positionnement prix via **Z-score pair** $(P - \mu_{\text{cat}}) / \sigma_{\text{cat}}$ ;
     - **15%** Pipeline futur & rareté ;
     - **10%** Saisonnalité ;
     - **5%** Signaux de désirabilité (favoris & avis).
   - *(4) Sortie :* `adjustmentType` (`increase` | `decrease` | `hold`), `suggestedPriceMin`, `suggestedPriceMax`, texte justificatif `evidence` et score de confiance.
   - *(5–6) Scénario reproductible & UI :* Visible directement sous **Pricing Recommendations** dans `/admin/pricing` (et filtré selon les règles déjà appliquées ou ignorées).
   - *(8) Service & Tables :* `buildSmartPricingRecommendations` dans `pricing-demand.analytics.ts` + `vehicles`, `reservations`, `delivery_quotes`, `favorite_vehicles`, `vehicle_reviews`.
**Expected result:** Recommandations classées par priorité sans jamais écraser un prix sans validation humaine de l'Admin.
**Professor explanation:** *(7) Explication simple :* "Each pricing recommendation comes from a weighted six-signal scoring model—balancing Bayesian-smoothed occupancy with prior k=3, conversion rate, peer price Z-score, forward bookings, seasonality, and wishlist interest—while leaving the final approval to a human administrator."
**Technical explanation:** `backend/src/dashboard/pricing-demand.analytics.ts` (`PricingDemandIntelligenceService`).
**Verification:** Cliquer sur **`Dismiss`** puis recharger ou consulter l'état en `platform_settings`.
**Alternative scenario:** Un véhicule avec un historique quasi nul est automatiquement tiré vers la moyenne catégorie grâce au facteur $k=3$, évitant des recommandations extrêmes aberrantes.
**Estimated duration:** 2 min 30
**Recovery procedure:** Ne pas approuver/supprimer de règle inutilement (ou `Rollback` juste après).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`pricing-demand-intelligence.spec.ts`, `predictive-analytics-security.spec.ts`)

---

### DEMO-069
**Scenario ID:** DEMO-069
**Functionality:** Algorithme 4 — Simulateur « What-If » à Élasticité Constante & Garde-fou $\pm 50\%$
**Objective:** Démontrer la simulation en direct de l'impact revenu/demande dans `RecommendationDrawer` et le garde-fou bloquant les erreurs humaines.
**Prerequisites:** Sur `/admin/pricing` -> clic sur une recommandation -> `RecommendationDrawer` ouvert.
**Interface:** Navigateur (`/admin/pricing` -> tiroir latéral `RecommendationDrawer`).
**Step-by-step actions:**
1. Ouvrir le tiroir d'une recommandation sur `/admin/pricing`.
2. Exposer les **8 points** :
   - *(1) Objectif :* Simuler l'effet d'un changement de prix journalier sur les réservations attendues et le CA estimé avant validation.
   - *(2) Entrées :* `simulatedDailyPrice`, `rentalDays`, `licensePlate`, `startDate` optionnelle.
   - *(3) Logique de traitement (Formule d'élasticité-prix constante) :*
     $$Q_{\text{sim}} = Q_{\text{base}} \times \left(\frac{P_{\text{sim}}}{P_{\text{actuel}}}\right)^{\varepsilon}$$
     avec $\varepsilon \in [-1{,}10,\; -0{,}75]$ selon le segment/sensibilité, combiné au multiplicateur saisonnier de `startDate` ; garde-fou **`SINGLE_STEP_VARIANCE_CAP = 50%`** et bornes absolues **`50 € – 50 000 €`**.
   - *(4) Sortie :* `projectedDemandDeltaPct`, `projectedRevenueEur`, `guardrailStatus` (`safe` / avertissement / rejet si > 50%).
   - *(5–6) Scénario reproductible & UI :* Modifier le champ **Simulated Daily Price** dans `RecommendationDrawer` à `+10%`, `-10%`, puis **`+80%`** pour voir la réponse du simulateur et le blocage du garde-fou à l'application !
   - *(8) Service & Tables :* `PricingDemandIntelligenceService.simulateRecommendation` -> `POST /api/admin/dashboard/pricing-demand/recommendations/:id/simulate` et `POST /api/admin/pricing/rules/apply`.
**Expected result:** Courbe d'impact immédiate ; impossible d'appliquer en 1 clic un prix à $+80\%$ ou $< 50 €$.
**Professor explanation:** *(7) Explication simple :* "Before saving any price change, admins can test scenarios in a constant-elasticity simulator where price elasticity ranges between -0.75 and -1.10. Built-in guardrails enforce a strict 50% maximum single-step variance and absolute Euro bounds."
**Technical explanation:** `RecommendationDrawer.tsx` + `PricingDemandIntelligenceService` + `DynamicPricingService.applyScopedRule` (`admin-pricing.spec.ts`).
**Verification:** Tester une augmentation $> 50\%$ à l'application : erreur `400` expliquant la limite de `50%`.
**Alternative scenario:** Appliquer temporairement à `+5%` puis cliquer immédiatement sur `Rollback` dans le tableau des règles pour démontrer la réversibilité complète.
**Estimated duration:** 2 min 30
**Recovery procedure:** Fermer le tiroir (ou `Rollback` si une règle a été appliquée).
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`admin-pricing.spec.ts`, `pricing-demand-intelligence.spec.ts`)

---

### DEMO-070
**Scenario ID:** DEMO-070
**Functionality:** Algorithme 5 — Maintenance Prédictive par Seuils Déterministes & Scoring Santé Flotte
**Objective:** Démontrer l'algorithme de prédiction d'entretien préventif (odomètre, calendrier, dommages récurrents et coûts).
**Prerequisites:** Page `/admin/maintenance` (ou terminal Vitest).
**Interface:** Navigateur (`/admin/maintenance`) + Terminal (`vitest`).
**Step-by-step actions:**
1. Présenter les **8 éléments** au professeur :
   - *(1) Objectif :* Anticiper les révisions mécaniques et repérer les véhicules à risque de panne ou de dégradation chronique avant location.
   - *(2) Entrées :* `vehicles.mileage_km`, historique `vehicle_maintenance_logs`, dates/kilométrages des dernières interventions, rapports de dommages (`incident_damages`, `return_damages`, `inspection_damages`) et dépenses cumulées.
   - *(3) Logique de traitement (Règles déterministes strictes — ZÉRO ML) :*
     - Intervalle standard révision : **`10 000 km`** ;
     - Alerte **`DUE SOON`** : moins de **`1 500 km`** restants avant le prochain palier `10 000 km` **ou** échéance calendaire $\le$ **`14 jours`** ;
     - Alerte **`OVERDUE`** : seuil dépassé (`km >= prochain_palier` ou date dépassée) ;
     - Détection de dommages récurrents : $\ge 2$ incidents sur la même zone carrosserie ;
     - Calcul du score de santé global (`healthScore`) et agrégation des coûts d'entretien.
   - *(4) Sortie :* Liste priorisée d'alertes (`critical`/`warning`/`ok`), kilométrage restant estimé, zones de fragilité récurrentes.
2. *(5–6) Scénario reproductible & UI :* Ouvrir `/admin/maintenance`, cliquer sur une fiche véhicule et lancer `cd backend; npx vitest run src/dashboard/fleet-maintenance-intelligence.spec.ts` (`8 tests passed`).
3. *(8) Service & Tables :* `FleetMaintenanceIntelligenceService` & `fleet-maintenance.analytics.ts` lisant `vehicles`, `vehicle_maintenance_logs`, `vehicle_preparations`, `incident_damages`, `return_damages`, `inspection_damages`.
**Expected result:** Alertes déterministes explicables et tests unitaires 8/8 verts.
**Professor explanation:** *(7) Explication simple :* "Our predictive maintenance engine uses clear deterministic rules—not machine learning—tracking a 10,000-kilometer service cycle with 1,500-kilometer and 14-day early warnings, plus recurring damage-zone detection across returns."
**Technical explanation:** `backend/src/dashboard/fleet-maintenance.analytics.ts`.
**Verification:** Affichage de `8 passed` dans Vitest et concordance avec l'odomètre réel dans `/admin/vehicles`.
**Alternative scenario:** Un véhicule nouvellement entretenu (`mileage_since_service = 0`) retrouve immédiatement un score sain dans l'aperçu.
**Estimated duration:** 2 min
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`fleet-maintenance-intelligence.spec.ts`)

---

### DEMO-071
**Scenario ID:** DEMO-071
**Functionality:** Algorithme 6 — Moteur Géospatial & Tarification par Zones (`zones` & `delivery`)
**Objective:** Montrer la logique géospatiale existante (`service_zones`, `delivery_pricing_rules`, normalisation ville/pays, devis `POST /booking/quotes`) tout en expliquant pourquoi la livraison porte-à-porte est bridée en réservation finale.
**Prerequisites:** Terminal (`zones.queries.spec.ts`, `delivery.queries.spec.ts`) et lecture DB `service_zones` (`HU-ALL`).
**Interface:** Terminal + SQL lecture seule (ou inspecter `POST /api/booking/quotes`).
**Step-by-step actions:**
1. Détail complet en **8 points** :
   - *(1) Objectif :* Normaliser les adresses (accents, casse, codes pays) et calculer les suppléments kilométriques/zonaux pour les devis persistés.
   - *(2) Entrées :* Ville/pays client, mode de remise (`pickupType`/`returnType`), tables `service_zones` (ex. `HU-ALL`) et `delivery_pricing_rules`.
   - *(3) Logique de traitement :* Normalisation diacritique (`NFD` strip), correspondance sur règles de zones actives, calcul de frais aller/retour `quoteDoorService` et persistance d'un devis daté `delivery_quotes`. **Décision métier actuelle :** les endpoints de disponibilité et création de réservation rejettent désormais explicitement `DOOR_TO_DOOR` pour imposer le retrait en agence (`APPROVED_POINT`).
   - *(4) Sortie :* Devis de zone chiffré dans `delivery_quotes` pour les points approuvés en agence, ou rejet `BadRequest` si `DOOR_TO_DOOR`.
2. *(5–6) Scénario reproductible :* Exécuter `cd backend; npx vitest run src/zones/zones.queries.spec.ts src/delivery/delivery.queries.spec.ts src/premium/premium-delivery.spec.ts` (`22 + 11 + 2 = 35 tests passed`). Montrer ensuite en SQL `SELECT code, name, country_code, active FROM service_zones;` (`HU-ALL`).
3. *(8) Service & Tables :* `ZonesQueries`, `DeliveryService`, `AvailabilityService` — tables `service_zones`, `delivery_pricing_rules`, `delivery_quotes`, `rental_locations`.
**Expected result:** 35 tests passent à 100%, prouvant à la fois le moteur de devis zonal et le durcissement mono-agence en vigueur.
**Professor explanation:** *(7) Explication simple :* "The backend includes a geospatial zone-matching and delivery pricing module backed by PostgreSQL service zones. However, for strict luxury insurance and handover control, final booking confirmation currently enforces single-agency showroom pickup and rejects door-to-door delivery."
**Technical explanation:** `backend/src/zones/zones.queries.ts` & `backend/src/delivery/delivery.service.ts`.
**Verification:** Résultat `35 passed` et présence de `HU-ALL` en base.
**Alternative scenario:** Appeler `/availability/check` avec `pickupType: 'DOOR_TO_DOOR'` -> `400 Pick-up and return are only available at an agency`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`zones.queries.spec.ts`, `delivery.queries.spec.ts`, `premium-delivery.spec.ts`)

---

### DEMO-072
**Scenario ID:** DEMO-072
**Functionality:** Algorithme 7 — Moniteur de Risques Opérationnels (`OperationsRiskMonitorService`)
**Objective:** Montrer la détection automatique des anomalies opérationnelles (paiements expirés, locations en retard, conflits) et l'API de remédiation.
**Prerequisites:** Terminal Vitest + `/admin` (bloc `Risk & Actions`).
**Interface:** Navigateur (`/admin`) + Terminal (`operations-risk-monitor.spec.ts`).
**Step-by-step actions:**
1. Détail complet en **8 points** :
   - *(1) Objectif :* Repérer les goulots d'étranglement avant impact financier ou satisfaction client (retards de restitution, fenêtres de paiement dépassées, réservations non vérifiées).
   - *(2) Entrées :* `reservations`, `rentals`, `payments`, `security_deposits`, `vehicles`.
   - *(3) Logique de traitement :* Moteur de classification déterministe par sévérité (`critical` / `warning` / `positive`) produisant des cartes d'action et exposant des workflows de résolution (`/operations-risk/actions/*` : `cancel-expired`, `send-reminder`, `flag-review`, `resolve`).
   - *(4) Sortie :* Liste priorisée `operationalHighlights` sur `/admin` et alertes actionnables.
2. *(5–6) Scénario reproductible :* Montrer les cartes **`Risk & Actions`** sur `/admin` et exécuter `cd backend; npx vitest run src/dashboard/operations-risk-monitor.spec.ts` (`15 tests passed`). Préciser avec honnêteté que les routes BFF `/api/admin/dashboard/operations-risk/actions/*` existent prêtes à l'emploi sans boutons déclencheurs directs sur les cartes `/admin` actuelles.
3. *(8) Service & Tables :* `OperationsRiskMonitorService` (`backend/src/dashboard/operations-risk-monitor.service.ts`) -> `reservations`, `rentals`, `payments`, `audit_logs`.
**Expected result:** `15 passed` et concordance sur `/admin`.
**Professor explanation:** *(7) Explication simple :* "The Operations Risk Monitor scans active rentals, expiring payment holds, and pending reviews into prioritized severity alerts, exposing backend remediation workflows like sending reminders or cancelling expired holds."
**Technical explanation:** `OperationsRiskMonitorService` + 5 routes proxy BFF dans `frontend/src/app/api/admin/dashboard/operations-risk/`.
**Verification:** Sortie Vitest `15 passed`.
**Alternative scenario:** Quand aucune anomalie critique n'est détectée, `/admin` affiche `All Nominal · No overdue items`.
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`operations-risk-monitor.spec.ts`)

---

### DEMO-073
**Scenario ID:** DEMO-073
**Functionality:** Algorithme 8 — Analytique Financière & Télémétrie Exécutive (`DashboardIntelligenceService`)
**Objective:** Montrer la consolidation mathématique sans approximation des revenus (encaissés Stripe, encaissés comptoir, contractés, pipeline en attente, taux de conversion et d'utilisation).
**Prerequisites:** Dashboard `/admin` ouvert + Terminal Vitest.
**Interface:** Navigateur (`/admin`) + Terminal (`dashboard-intelligence.spec.ts`).
**Step-by-step actions:**
1. Détail en **8 points** :
   - *(1) Objectif :* Distinguer avec précision comptable l'argent réellement encaissé (`collected`), les dépôts en séquestre (`depositsHeld`), le revenu engagé (`contracted`) et le pipeline fragile (`pendingPipeline`).
   - *(2) Entrées :* `payments` (hors lignes synthétiques/annulées), `security_deposits`, `reservations`, `vehicles`.
   - *(3) Logique de traitement :* Agrégations SQL/TS par fenêtre glissante (`7D`, `30D`, `90D`) avec calcul exact des deltas absolus et en pourcentage par rapport à la fenêtre précédente équivalente ($[t-2D, t-D]$ vs $[t-D, t]$), plus calcul du taux de conversion (`confirmed+ / totalInPeriod`) et d'utilisation flotte.
   - *(4) Sortie :* KPIs Dashboard + séries temporelles SVG + variations comparatives.
2. *(5–6) Scénario reproductible :* Basculer entre `7D` et `90D` sur `/admin` et exécuter `cd backend; npx vitest run src/dashboard/dashboard-intelligence.spec.ts` (`7 tests passed`).
3. *(8) Service & Tables :* `DashboardIntelligenceService` (`backend/src/dashboard/dashboard-intelligence.service.ts`) -> `payments`, `security_deposits`, `reservations`, `vehicles`, `rental_locations`.
**Expected result:** Séparation stricte revenus vs dépôts de garantie remboursables (les cautions ne gonflent jamais le chiffre d'affaires !).
**Professor explanation:** *(7) Explication simple :* "Our financial analytics engine compares rolling 7, 30, and 90-day windows against prior periods while strictly isolating collected revenue from refundable security deposits so escrow holds never inflate turnover figures."
**Technical explanation:** Requêtes SQL agrégées dans `dashboard-intelligence.service.ts`.
**Verification:** Résultat `7 passed` dans Vitest et cohérence avec `Payments & Revenue` (`/admin/finance`).
**Alternative scenario:** Si une période précédente vaut `0 €`, `deltaPercent` renvoie `null` sans division par zéro (`NaN`/`Infinity`).
**Estimated duration:** 1 min 30
**Recovery procedure:** Aucune.
**Statut de vérification:** `[TESTÉ — AUTOMATISÉ]` (`dashboard-intelligence.spec.ts`)
