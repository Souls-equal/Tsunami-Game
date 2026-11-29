# Moteur du chenal

## Du prototype à une manche

| Avant | Maintenant |
| --- | --- |
| `TTimers`, un intervalle par mob, cible atteinte jamais nettoyée | Une horloge de monde à 20 Hz. Délais sous forme de dates en ticks (`dressAt`, `launch`, `until`, `anchorAt`). Pas de rappel différé qui survive à son propriétaire. |
| `spawnMob` / `generateWave` placés à la main | `Surf` annonce et lance un front partagé de un ou deux segments `NPC`. Trajectoire déterministe du phare vers le quai ; mesures toutes les deux frames de simulation. |
| Même joueur poussé tous les quatre ticks | Collision continue dans le repère de la vague, un ensemble de joueurs déjà touchés **par front**, partagé entre les deux moitiés. |
| `showPoint` vers la fin seulement | `Interface.point` indique l’embarquement à quai et le phare en course ; aucun objectif intermédiaire ne bloque l’arrivée. |
| `spawnNPC` et ses intervalles permanents | Deux guides enregistrés, habillés après deux ticks, réancrés tous les quinze. Ils libèrent leurs places quand tout le monde est en course. |
| `onPlayerChat` rediffuse tout | Préfixe stylé natif, alias `!ts` consommé une seule fois. Les autres canaux et commandes restent ceux du moteur. |

Ces anciens noms ne sont pas des fonctions à rappeler depuis des Code Blocks. Retirer les anciens blocs de lancement : les signaux, l’apparition des vagues et le nettoyage sont automatiques.

## Chemin d’exécution

- **`src/worldCode.js`** : seuls points d’entrée globaux de F8. `createWorld(api)` possède son propre état. Chaque callback est isolé ; un même type d’erreur n’inonde pas le chat à chaque tick.
- **`src/game/world.js`** : raccordement du Shop, des commandes et des événements ; rattache aussi les marins déjà présents au premier tick. Pas de lecture de toute la liste des joueurs pour chaque vague.
- **`src/game/regatta.js`** : `port → depart → course → podium → port`. Réservations séparées des courses en cours. La fin d’un joueur retire son état de course **avant** d’attribuer une victoire ; un second passage ne peut pas redonner la récompense. Un départ vide est annulé, le dernier coureur parti termine la manche. Un lobby vide ne conserve pas de fronts, de PNJ ni de liste de résultats.
- **`src/core/`** : repère orthonormé longitudinal/transversal, progression météo, intersection segment/boîte sur trois axes, validation du carnet et chronos. Pas d’API de jeu. Dans `contactTime`, les intervalles sur chaque axe doivent se recouper au **même instant** ; être à gauche avant la vague et à hauteur après ne suffit pas. L’instant d’entrée sert à rechercher l’abri à la position du **contact**, pas à la dernière position reçue.
- **`src/game/surf.js`** : chaque alerte fige le type et les voies. À l’émission, l’origine est à 42 blocs de la tête de course, plafonnée à 8 blocs derrière le phare. Vitesses 8 / 11 / 14 blocs/s, espacement nominal des émissions 8 / 6 / 5 s. Le régime ne redescend pas dans une manche. Deux guides et quatre fronts de deux segments au plus : dix PNJ gérés dans le pire cas, pas dix par joueur. Les fronts qui ont dépassé le dernier coureur ou le départ expirent.
- **`src/bloxd/actors.js`** : registre des seuls mobs possédés par le jeu. Une apparition refusée, un mesh en attente ou rejeté, un mob invalide ou un déplacement en échec ne doit pas produire de dégâts invisibles. `onMobDespawned` oublie l’identifiant. Retrait du registre avant `despawnMob`, qui peut rappeler le script immédiatement.
- **`src/bloxd/coins.js`** : un mesh `BloxdBlock` sans physique par pièce partagée, au plus deux créations par mesure dans un rayon longitudinal de 42 blocs d’un coureur. Un quota ou un placement refusé est réessayé après deux secondes. Seules les pièces effectivement placées et valides se ramassent (rayon horizontal de 1,65 bloc, écart vertical de 1,25). Chaque `run.collected` empêche un second crédit ; `canSee` cache la pièce à ce seul marin. Les sorties de la manche nettoient le champ et `onEntityDeleted` oublie les identifiants disparus.
- **`src/bloxd/outfits.js`** : la planche multiplie le `speedMultiplier` initial et le restaure à la sortie, même sur abandon. Des meshes suiveurs facultatifs matérialisent la planche et la bouée sans remplacer un équipement du joueur ; un quota visuel ne désactive pas leurs effets. La bouée est retirée sur le premier impact non protégé. L’ancre acquise autorise l’action temporisée ; aucune activation gratuite au départ.
- **`src/core/logbook.js`**, **`src/bloxd/books.js`** : lecture des carnets v1/v2, une seule écriture du profil complet par ramassage, achat ou victoire. Le serveur choisit le prix dans `GEAR` et valide solde, propriété et absence de course active ; il n’accepte ni prix ni quantité du client. Les boutons du Shop ont un coût natif nul pour ne pas débiter deux monnaies. Commande et Shop appellent la même transaction. En cas d’échec d’écriture, le dernier état sale est réessayé à `doPeriodicSave`, à la sortie ou à la fermeture. En cas d’échec de lecture, on joue en mémoire sans écraser un bon carnet.
- **`src/bloxd/course-kit.js`** : le plan de blocs n’est calculé et exécuté que sur confirmation propriétaire. Les rectangles sont fractionnés, pas le lobby entier. Le constructeur de blocs requiert un axe cardinal et des coordonnées entières ; la physique des fronts fonctionne aussi sur un axe oblique.
- **`preview/`** : client solo séparé. Seul l’adaptateur remplace `api`, jamais le moteur. Les fichiers d’interface, la police, l’illustration, Canvas et Web Audio n’entrent pas dans le bundle F8.

### Adapter sa carte

Régler `MAP.start`, `MAP.finish`, `MAP.groundY`, `MAP.rocks` et `MAP.coins` dans `src/config.js`. Chaque rocher a une **fraction de longueur**, un **décalage latéral** et une **hauteur** ; pour une pièce, la dernière valeur est sa **dénomination (1, 3 ou 5)**. Sur le tracé du kit, la pièce est à hauteur de la terrasse correspondante. Le kit et la borne partent des mêmes rectangles de blocs dans `makeCourse`. Sur une carte existante, reproduire ou ajuster ce relief ; F8 ne construit rien de lui-même.

La collision utilise les pieds du joueur côté serveur. L’abri au sol est testé vers le phare : le pied d’une masse de pierre doit commencer dans les trois blocs suivants et se prolonger assez haut pour arrêter cette crête. `stone` dans `core/course.js` contient les matériaux reconnus. Une montée au-dessus de la crête, quelle que soit la roche, suffit aussi. Les berges prennent `bankWidth` blocs de plus de chaque côté du demi-canal `halfWidth` ; leur sécurité ne dépend pas de la valeur d’une pièce ou d’un achat.

Garder un parcours horizontal. Les voies se décalent **perpendiculairement** à l’axe. Ajuster ensemble `halfWidth`, `laneWidth` et `laneSpacing` : le mesh `Light Blue Wave` doit couvrir la même zone que sa hitbox. `WAVES` regroupe taille, décalage, épaisseur, hauteur et dégâts. `GEAR` fixe les prix ; `RULES` les durées, l’accélération de la planche, le push, les sauvetages et le budget de fronts. Si tu changes un effet, ajuste aussi sa description dans `GEAR`. Reconstruis, teste, puis recolle le bundle dans F8.

## Recette dans un vrai lobby

1. **Installation sur une copie.** Coller le bundle seul ; vérifier qu’aucun bloc n’a changé et que le spawn reste sûr. Sur une copie vide uniquement, confirmer le kit. Contrôler les cinq rochers, les deux berges, le sol du quai/départ et les rails sous la piste.
2. **Traversée libre à deux.** Un marin franchit la ligne au bout d’une berge sans balise ni pièce ; l’autre coupe par le milieu. Les deux sont classés. Un troisième qui arrive en route réserve la manche suivante, sans prendre de dégâts ni gagner d’argent.
3. **Abris et vagues.** Voir venir les trois tailles du phare vers le port. Comparer, sur un même front, un marin exposé et un autre à couvert : sur une berge, au sommet, puis entre le port et le pied d’un rocher. Une petite butte ne protège pas de la lame de fond. Vérifier orientation/hauteur réelles de `HeadMesh`, couture et impulsion. Si aucun mob n’apparaît, contrôler quota NPC, chunks chargés et protection de spawn.
4. **Récolte partagée, récompense individuelle.** Tous deux touchent la même pièce : +1, +3 ou +5 chacun. Elle disparaît pour chacun à sa propre prise. Se laisser repêcher, repasser au même endroit : pas de double gain. Recommencer une manche : la pièce est de nouveau disponible. Vérifier aussi le rejet d’une prise trop bas sous un sommet.
5. **Équipement.** Avec et sans assez d’argent, acheter au Shop puis via la commande. Contrôler le prix, le refus d’un doublon et le solde après reconnexion. Comparer un trajet avec/sans planche ; activer l’ancre au bon moment ; vérifier que la bouée absorbe un seul choc par traversée. Après arrivée, abandon, K.-O. sans sauvetage, délai, déconnexion ou fermeture : aucun accessoire orphelin et vitesse initiale au port.
6. **Intégration.** Relire `/ts carnet` sur un ancien profil, vérifier le meilleur chrono et l’équipement après sauvegarde. Vérifier le refus de `/ts construire confirmer` pour un joueur ordinaire, l’absence de suppression de PNJ étrangers et d’écrasement de l’inventaire.

La suite Node vérifie ces règles et les contrats des appels avec une API simulée ; elle ne prétend pas vérifier le rendu du client Bloxd ou les quotas du serveur de production.
