# Tsunami Game · World Code Bloxd.io

**[F8 de la carte originale](world-code/worldCode.js)** · [Réglages d’origine](src/config.js) · [Moteur et tests](docs/MOTEUR.md)

Les **Code Blocks de ta carte** restent la source des positions et du rythme. Garde leurs appels, tes spawns, ton terrain et tes déclencheurs. Le F8 ne construit rien, ne téléporte personne et ne lance pas de manche. Le seul repère absolu fourni est la flèche `end` à **`[8, 1, 300]`** ; ce n’est pas un détecteur d’arrivée.

### Contrat conservé

| Appel existant | Effet |
| --- | --- |
| `spawnMob(playerId, x, y, z, targetPos, waveTypeIndex)` | Porteur `NPC` à `[x, -4, z]` ; IA vers **la cible XYZ** du bloc. Types `0/1/2` : `small/medium/large`, mêmes meshes, même poussée, dégâts `10/15/20`. |
| `generateWave(playerId, x, y, z, targetPos)` | Un seul tirage pour deux porteurs ; **origine et cible du second à `+20` sur l’axe X du monde**, même en diagonale. Pas de générateur périodique implicite. |
| `spawnNPC(playerId, pos, type)` | Position exacte, Y inclus. `1` : Grass Slab + Dirt ; `2` : Jack o’Lantern. Habillage à `+2` ticks ; réancrage tous les `15` ticks depuis l’appel. |
| `showPoint(playerId)` | Sur demande uniquement : `end`, `The end`, distance affichée, `#1D4ED8`. |
| `setTickTimeout` / `setTickInterval` / `clearTickTimeout` / `clearTickInterval` | Globals et handles numériques conservés, avec `TTimers`. Timeout `0` synchrone ; intervalle par défaut d’un tick. |

La hitbox suit **la position effective du porteur**, pas une progression calculée par le script. Tous les joueurs dans son volume peuvent être touchés à chaque échantillon de **4 ticks**. Ni liste de participants, ni immunité après un premier choc, ni masque de terrain inventé. Le chat public garde `[Owner][Coder]` pour `K4miNoK4mi`, `[Player]` sinon ; les messages commençant par `!` après `trim()` ne sont pas interceptés.

**Intégration :** le [bundle généré](world-code/worldCode.js) remplace les définitions F8 fournies, **pas les blocs appelants**. Ne conserve pas un second `tick` de l’ancien timer. Si ton F8 contient d’autres callbacks non fournis, conserve leur logique dans le dispatch de [`src/worldCode.js`](src/worldCode.js) (un callback par nom). Rien à reporter depuis le parcours de la démo.

### Maintien des chunks

Le F8 relit **un bloc par chunk de 32 × 32 × 32** avec `api.getBlock`. Il entretient la flèche et, dès leur premier appel, les deux couloirs de vague (porteur à `−4`, largeur et hauteur du front), les emplacements de PNJ et les sites de pièces. Les lectures continuent **entre les vagues et sans joueur à proximité**, tant que le lobby exécute ses ticks. Aucun bloc n’est modifié.

- **Tes générateurs habituels ne changent pas.** Si les chunks des origines et des cibles répondent, le spawn reste immédiat dans le budget du tick. Sur `"Unloaded"`, réponse absente ou budget épuisé, `generateWave` garde son tirage et attend les deux voies avant d’émettre la paire. Un refus de `attemptSpawnMob` sur terrain déjà chargé (quota, protection…) n’est pas rejoué.
- **Pour toute la zone dès l’ouverture**, y compris les Code Blocks distants qui n’ont pas encore tourné : mettre les deux coins XYZ réels dans `KEEP_LOADED_AREAS` sous la forme `[[coinA, coinB]]` dans [`src/config.js`](src/config.js), puis reconstruire. Depuis un bloc d’initialisation déjà chargé, `Tsunami.keepArea(coinA, coinB)` fait de même pour la session (`false` si la zone est invalide ou trop grande). Les trajets découverts en jeu ne sont pas écrits en DB.
- `Tsunami.chunkStatus()` expose `tracked`, `lastReady` (dernière lecture réussie, **pas** une garantie de résidence) et `pendingSpawns`. `clearWaves()` annule aussi les vagues en attente **sans arrêter le maintien**. Le moteur reste maître du streaming et des quotas.

### Ce qui change en jeu

- L’IA reste sur son trajet (`hold`). Une cible verticale sans direction XZ ne consomme plus de slot. À destination, le dernier impact est traité, puis le porteur est *despawn* sans mort ni drop. Un porteur bloqué 600 ticks est également retiré ; un long trajet en mouvement n’expire pas. Le despawn naturel à distance est empêché uniquement pour les acteurs suivis.
- Les rappels d’un acteur disparu sont annulés, y compris avant l’habillage. Les segments dus au même tick partagent une seule lecture des positions des joueurs. `Tsunami.status()` donne `{waveCarriers, npcs, timers}` ; `Tsunami.clearWaves()` retire **tes porteurs seulement**, pas les PNJ de décor ni les minuteries d’autres blocs.
- Un **quatrième argument facultatif** transforme un PNJ choisi en interaction : `spawnNPC(playerId, posDuPNJ, 2, monDialogue)`. `monDialogue(joueur, mobId)` est appelé à portée, une fois par appui, pas en boucle quand on maintient Interagir. Sans ce quatrième argument, les deux costumes restent purement décoratifs.

### Pièces et équipement · branchement facultatif

Aucune pièce, boutique ou zone de départ prédéfinie. Si tu veux utiliser l’équipement sur **ton** tracé, les points de branchement sont indépendants :

| Depuis ton bloc | Appel |
| --- | --- |
| Emplacement d’une pièce | `Tsunami.coin(posDuMesh, valeur)` — XYZ exacts du centre ; cuivre `1`, argent `3`, or `5`. Réenregistrer le même site est sans effet. |
| Départ existant / fin ou abandon existant | `Tsunami.begin(playerId)` / `Tsunami.end(playerId)` — active/désactive l’équipement et la collecte **pour ce joueur**. Ne le déplace pas et ne lance aucune vague. |
| Boutique existante | `Tsunami.shop(playerId)` ; ou `spawnNPC(playerId, posDuPNJ, type, Tsunami.shop)` si tu choisis d’en faire un marchand. |

La prise est individuelle, une fois par site et par traversée. Bouée **8** : absorbe le premier front ; ancre **12** : Interagir protège `32` ticks, recharge `180` ; planche **18** : vitesse ×`1,35`, puis restauration de la valeur antérieure si aucun autre bloc n’a modifié la vitesse entre-temps. Achats hors traversée, prix vérifié côté monde. `/ts boutique`, `/ts acheter bouee|ancre|planche` et `/ts ancre` ne s’activent que pour un joueur entré dans l’extension via un bloc. L’argent et les achats utilisent `tsunami.log.v1` sans écraser un profil illisible. Sans branchement, il n’y a ni Shop Tsunami ni accès DB.

### Développement

`npm ci && npm run build && npm run check && npm test` (Node ≥ 20). Les [extraits de comparaison](reference/worldCode.original.js) ne sont pas à coller : la suite les utilise pour vérifier les effets du F8 sur une API simulée. Le rendu, le pathfinding et les quotas réels restent à valider dans Bloxd.

**Archive navigateur :** `npm run preview` sert *Marée Arcade*, la démo solo des premières versions, sur un **tracé fictif**. Son code de parcours est isolé dans [`preview/demo/`](preview/demo/) ; le build refuse de l’inclure dans le F8. Ce n’est ni une reconstitution de ta carte ni une étape d’installation.
