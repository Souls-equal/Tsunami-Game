# Moteur du chenal

## Du prototype à une manche

| Avant | Maintenant |
| --- | --- |
| `TTimers`, un intervalle par mob, cible atteinte jamais nettoyée | Une horloge de monde à 20 Hz. Délais sous forme de dates en ticks (`dressAt`, `launch`, `until`, `anchorAt`). Pas de rappel différé qui survive à son propriétaire. |
| `spawnMob` / `generateWave` placés à la main | `Surf` annonce et lance un front partagé de un ou deux segments `NPC`. Trajectoire déterministe du phare vers le quai ; mesures toutes les deux frames de simulation. |
| Même joueur poussé tous les quatre ticks | Collision continue dans le repère de la vague, un ensemble de joueurs déjà touchés **par front**, partagé entre les deux moitiés. |
| `showPoint` vers la fin seulement | `Interface.point` actualise la flèche de la prochaine balise et celle du phare, puis les retire à la sortie. |
| `spawnNPC` et ses intervalles permanents | Deux guides enregistrés, habillés après deux ticks, réancrés tous les quinze. Ils libèrent leurs places quand tout le monde est en course. |
| `onPlayerChat` rediffuse tout | Préfixe stylé natif, alias `!ts` consommé une seule fois. Les autres canaux et commandes restent ceux du moteur. |

Ces anciens noms ne sont pas des fonctions à rappeler depuis des Code Blocks. Retirer les anciens blocs de lancement : les signaux, l’apparition des vagues et le nettoyage sont automatiques.

## Chemin d’exécution

- **`src/worldCode.js`** : seuls points d’entrée globaux de F8. `createWorld(api)` possède son propre état. Chaque callback est isolé ; un même type d’erreur n’inonde pas le chat à chaque tick.
- **`src/game/world.js`** : raccordement du Shop, des commandes et des événements ; rattache aussi les marins déjà présents au premier tick. Pas de lecture de toute la liste des joueurs pour chaque vague.
- **`src/game/regatta.js`** : `port → depart → course → podium → port`. Réservations séparées des courses en cours. La fin d’un joueur retire son état de course **avant** d’attribuer une victoire ; un second passage ne peut pas redonner la récompense. Un départ vide est annulé, le dernier coureur parti termine la manche. Un lobby vide ne conserve pas de fronts, de PNJ ni de liste de résultats.
- **`src/core/`** : repère orthonormé longitudinal/transversal, progression météo, intersection segment/boîte sur trois axes, validation du carnet et chronos. Pas d’API de jeu. Dans `sweptHit`, les intervalles sur chaque axe doivent se recouper au **même instant** ; être à gauche avant la vague et à hauteur après ne suffit pas.
- **`src/game/surf.js`** : chaque alerte fige le type et les voies. À l’émission, l’origine est à 42 blocs de la tête de course, plafonnée à 8 blocs derrière le phare. Vitesses 8 / 11 / 14 blocs/s, espacement nominal des émissions 8 / 6 / 5 s. Le régime ne redescend pas dans une manche. Deux guides et quatre fronts de deux segments au plus : dix PNJ gérés dans le pire cas, pas dix par joueur. Les fronts qui ont dépassé le dernier coureur ou le départ expirent.
- **`src/bloxd/actors.js`** : registre des seuls mobs possédés par le jeu. Une apparition refusée, un mesh en attente ou rejeté, un mob invalide ou un déplacement en échec ne doit pas produire de dégâts invisibles. `onMobDespawned` oublie l’identifiant. Retrait du registre avant `despawnMob`, qui peut rappeler le script immédiatement.
- **`src/bloxd/books.js`** : lecture à l’arrivée, écriture à la victoire. En cas d’échec d’écriture, la même valeur sale est réessayée à `doPeriodicSave`, à la sortie ou à la fermeture. En cas d’échec de lecture, on ne risque pas d’écraser un bon record.
- **`src/bloxd/course-kit.js`** : le plan de blocs n’est calculé et exécuté que sur confirmation propriétaire. Les rectangles sont fractionnés, pas le lobby entier. Le constructeur de blocs requiert un axe cardinal et des coordonnées entières ; la physique des fronts fonctionne aussi sur un axe oblique.
- **`preview/`** : client solo séparé. Seul l’adaptateur remplace `api`, jamais le moteur. Les fichiers d’interface, la police, l’illustration, Canvas et Web Audio n’entrent pas dans le bundle F8.

### Adapter sa carte

Régler `MAP.start`, `MAP.finish`, `MAP.groundY` et les fractions/décalages des balises dans `src/config.js`. Garder un parcours horizontal, les pieds au-dessus d’un sol solide. Les deux moitiés se décalent **perpendiculairement** à l’axe et non systématiquement de `+20` sur X. Ajuster ensemble `halfWidth`, `laneWidth` et `laneSpacing` si l’on change la largeur : les meshes `Light Blue Wave` doivent couvrir la même zone que leur hitbox. `WAVES` regroupe taille du mesh, décalage, épaisseur, coefficients de hauteur et de dégâts. `RULES` règle l’ancre, le push, les bouées, les délais et le budget de fronts. Après édition : reconstruire, tester, puis recoller dans F8.

## Recette dans un vrai lobby

1. **Installation sur une copie.** Coller le bundle seul ; vérifier qu’aucun bloc n’a changé et que le spawn reste sûr. Sur un espace vide uniquement, confirmer le kit. Contrôler le sol du port/départ et les rails sous la piste.
2. **Départ à deux.** Vérifier le Shop et ses alternatives (plaque, PNJ, commande). Une seule flèche de chaque type par coureur. Un troisième joueur qui arrive en route réserve la manche suivante, sans subir les vagues.
3. **Visuels et physique.** Voir la houle arriver du bon côté, puis tester une déferlante et un mur. Vérifier l’orientation réelle de `HeadMesh`, l’affleurement du mesh au sol, les dégâts à la couture, la voie libre, le refuge haut et l’ancre. Ajuster le décalage dans `WAVES` si nécessaire pour ta carte. Si aucun mob n’apparaît, vérifier le quota NPC, les chunks chargés et la protection de spawn avant d’augmenter la fréquence.
4. **Règles de course.** Le phare seul ne gagne rien. Valider Dunes → Estacade → Brisant, tomber d’un bord, vérifier le repêchage à la dernière balise. Finir à deux, dans des ordres différents. Tester aussi K.-O., abandon, délai atteint, déconnexion pendant un front et retour au port vide.
5. **Persistance et permissions.** Relire `/ts carnet` après reconnexion, vérifier que le meilleur chrono n’augmente pas. Tester le refus de `/ts construire confirmer` pour un joueur ordinaire. Vérifier qu’aucun PNJ étranger n’a disparu et qu’aucune option d’inventaire n’a été modifiée.

La suite Node vérifie ces règles et les contrats des appels avec une API simulée ; elle ne prétend pas vérifier le rendu du client Bloxd ou les quotas du serveur de production.
