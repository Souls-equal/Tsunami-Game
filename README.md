# Tsunami Run · La traversée du phare

![Une déferlante devant le phare du chenal](preview/assets/port.webp)

Un mini-jeu multijoueur pour **Bloxd.io**, avec une borne solo pour s’entraîner. Traverse le canal jusqu’à la ligne du phare (**`z=300`**), par où tu veux : **aucune balise obligatoire**. Les tsunamis viennent du phare. Tu peux les laisser passer depuis les berges ou t’abriter derrière les rochers du milieu. La route la plus exposée rapporte aussi les meilleures pièces. Entre deux traversées, dépense ton argent pour t’équiper.

**[World Code prêt à coller](world-code/worldCode.js)** · [Réglages du jeu](src/config.js) · [Essai dans le navigateur](#la-borne-solo) · [Fonctionnement du moteur](docs/MOTEUR.md)

## Installer dans Bloxd

1. Garde une copie de ton monde et de son ancien code. Dans **F8 → World Code**, **remplace** les anciens extraits par l’intégralité de [`world-code/worldCode.js`](world-code/worldCode.js) (vue *Raw* sur GitHub). Ne l’ajoute pas après `TTimers` : le jeu a son propre `tick` et ses propres callbacks. Aucun Code Block ni hébergement n’est nécessaire.
2. **Carte existante :** prépare les points ci-dessous ou adapte `src/config.js` puis reconstruis le bundle. Le jeu **ne pose aucun bloc automatiquement**. Si le quai n’est pas chargé ou praticable, le joueur conserve son point d’apparition ; si le départ n’est pas praticable, la manche est annulée.
3. **Alternative sur une copie vide :** le propriétaire peut construire le parcours fourni, avec `/ts construire` puis la commande de confirmation décrite ci-dessous.
4. Ouvre la **Capitainerie** dans le Shop, marche sur la plaque d’embarquement, interagis avec le Maître du port ou tape **`/ts jouer`**. Une seule inscription suffit pour lancer le compte à rebours. Pas besoin d’un deuxième joueur.

Pour une course équitable, utilise les réglages de monde **sans vol créatif** et sans téléportations libres. Le script ne vide aucun inventaire et ne change pas les modes de jeu.

### Parcours par défaut

| Repère | Coordonnées | Fonction |
| --- | --- | --- |
| Quai / guides | `[8, 1, -10]` | Accueil ; Maître du port à `x=3`, Vigie à `x=13` |
| Plaque d’or | `[8, 0, -4]` | **Coordonnées du bloc** sur lequel marcher |
| Départ | `[8, 1, 0]` | Départ commun au signal |
| Cinq rochers | `z=42, 96, 150, 204, 258` | Au milieu du canal ; leurs sommets sont à **3, 5, 8, 5, 8 blocs** au-dessus du sol |
| Deux passages latéraux | `x=-17…-13` et `x=28…32` (blocs) | Berges de 5 blocs de large, hors de la trajectoire des trois tailles de vague |
| Le phare | `[8, 1, 300]` | Centre de la ligne d’arrivée ; elle compte **sur toute la largeur**, berges comprises |

Le canal lui-même fait 40 blocs de large (`x=-12…27`). Les pieds sont à `y=1` sur le tablier (`y=0`). Laisse deux blocs libres au-dessus du quai et du départ. Les rochers du kit forment de vraies marches ; on peut aussi gagner le phare par une berge sans en gravir un seul. Sur ta propre carte, place les pièces à portée des joueurs en adaptant le tracé dans [`src/config.js`](src/config.js).

Sous la digue, prévois un passage libre pour les deux PNJ de vague à `x=-2` et `x=18`, au niveau `y=-4`, avec appui à `y=-5`. Le mesh attaché dépasse du plancher. Leur mouvement est piloté sur l’axe du chenal : pas de recherche de chemin vers une cible enterrée.

### Kit de construction facultatif

**`/ts construire confirmer` remplace des blocs. À réserver à une copie vide, pas à ta carte historique.** Sur la configuration livrée, son emprise est `x=-17…32`, `z=-16…310`, `y=-5…10`. Il pose le sol bleu du canal, les deux berges en bois, deux rails sous la piste, les cinq rochers en terrasses et un petit phare. Les pièces sont des objets visuels, pas des blocs à casser. Il ne creuse pas de tunnel et n’aplanit pas le terrain ; l’espace du chenal doit être libre. Il n’existe pas d’annulation des blocs déjà posés.

Le chantier n’est possible qu’à quai, sans départ réservé. Il avance d’un petit rectangle par tick (256 blocs maximum), cède le tick si le budget moteur est bas, et interdit d’embarquer avant la fin. `/ts etat` indique l’avancement. Un arrêt, une erreur de pose ou le départ du bâtisseur interrompt le chantier. Seul `api.ownerDbId` comparé à l’identifiant **permanent** du joueur (ou un ID explicitement inscrit dans `BUILDERS`) l’autorise ; ni le pseudo ni le tag doré ne donnent ce droit.

## Une traversée

- **Embarquement :** 5 secondes pour rejoindre le même départ. Une inscription en pleine course réserve la **prochaine** marée ; le spectateur ne prend ni impulsion ni dégâts des vagues.
- **En mer :** tu as 150 secondes pour atteindre le phare. La flèche bleue indique l’arrivée. Aucune pièce, aucun équipement et aucun refuge n’est exigé pour finir.
- **Lire la mer :** houle, déferlante, puis lame de fond. La vitesse et la cadence montent avec l’avancée de la tête de course ou le temps écoulé. Deux fronts sur trois balaient les deux voies ; le bulletin signale aussi les passages libres.
- **Éviter un choc :** emprunte une berge en bois, grimpe au-dessus de la crête ou reste **juste derrière un rocher, côté port**, avec la pierre entre toi et la vague. La petite butte arrête la houle, mais pas une lame de fond. Il n’y a pas de cercle d’invulnérabilité autour des rochers.
- **Naufrage :** une chute hors du parcours ou un K.-O. consomme un sauvetage. Retour au dernier appui praticable sur une berge ou un rocher (sinon au départ), avec 3 secondes de protection. Après **deux sauvetages**, le naufrage suivant termine la course. L’argent ramassé reste acquis.
- **Arrivée :** classement dans l’ordre d’arrivée. Le premier n’arrête pas les autres. Quand il ne reste plus de coureur ou que le délai expire, le podium reste 8 secondes, puis le port rouvre. Les fronts sont retirés ; il faut réserver pour rejouer.

| Vague | Mesh `Light Blue Wave` | Épaisseur | Haut de la zone dangereuse¹ | Dégâts |
| --- | ---: | ---: | ---: | ---: |
| Houle (`small`) | ×1,30 | 1,5 | `y=3,20` | 10 |
| Déferlante (`medium`) | ×1,50 | 2 | `y=5,45` | 15 |
| Lame de fond (`large`) | ×1,95 | 2 | `y=8,00` | 20 |

¹ Hauteur des pieds sur la carte livrée. Chaque moitié fait 19,6 blocs de large, les centres sont espacés de 20. Un choc pousse vers le port (75 horizontal, 1,2 vertical). **Un front ne touche un marin qu’une fois**, même à cheval sur les deux meshes. Sans barre de santé, seule la poussée s’applique.

### Pièces et échoppe

Touche une pièce pour l’encaisser : **cuivre = 1**, **argent = 3**, **or = 5** d’argent. Le parcours compte 22 emplacements : quelques sous sur les berges, des pièces au milieu et de l’or en haut des rochers. En multijoueur, une pièce prise disparaît **pour toi seulement**. Ni le repêchage ni un aller-retour ne permettent de la reprendre ; elle revient à la prochaine manche.

Entre deux courses, ouvre **Shop → Échoppe du port**, ou tape `/ts boutique` pour voir les prix. Les achats sont permanents, payés avec cette bourse (pas avec des objets de l’inventaire) et équipés automatiquement.

| Objet | Prix | Effet pendant la traversée |
| --- | ---: | --- |
| Bouée | 8 | Absorbe automatiquement le premier choc qui t’aurait atteint, poussée **et** dégâts. Se regonfle à chaque départ. |
| Ancre | 12 | **Interagir** (ou `/ts ancre`) pour résister aux vagues pendant **1,6 s** ; recharge de **9 s** depuis l’activation. Ne protège pas des chutes. |
| Planche de surf | 18 | **+35 % de vitesse** par rapport à ta vitesse habituelle. Retirée à la fin de la course. |

### Carnet, commandes et guides

Le carnet conserve l’argent, les équipements, les arrivées, le meilleur chrono et les traversées sans choc ni sauvetage. La clé DB reste `tsunami.log.v1` : les anciens records sont repris, avec une bourse vide et aucun équipement au premier chargement de l’ancien format. Le grade passe de **Mousse** à **Matelot** (1 arrivée), **Pilote** (3), **Capitaine** (8), puis **Légende du phare** (20). Seules les arrivées classées comptent. Une DB indisponible laisse jouer en mémoire ; une lecture impossible ou une version inconnue n’est pas écrasée. Le **podium** est celui de la marée du lobby, pas un classement mondial.

| Commande | Action |
| --- | --- |
| `/ts jouer` · `/ts quitter` | Réserver une place / quitter la file ou la course |
| `/ts boutique` · `/ts acheter bouee` (ou `ancre`, `planche`) | Voir le catalogue / acheter hors course |
| `/ts ancre` | Même protection qu’Interagir, **si l’ancre est acquise** |
| `/ts aide` · `/ts carnet` · `/ts podium` | Règles, profil personnel, cinq premières arrivées |
| `/ts etat` | Phase, marins, fronts et PNJ gérés, chantier éventuel |
| `/ts construire` · `/ts construire confirmer` | Avertissement / construction explicite (propriétaire) |
| `/ts arreter` | Annuler la manche, la file et le chantier, sans effacer de blocs (propriétaire) |

`!ts …` dans le chat est l’alias des commandes. Le Maître du port porte toujours sa terre et sa dalle d’herbe ; la Vigie à tête de citrouille ouvre ton carnet. Leurs interactions sont locales et temporisées. Le chat conserve `[Owner][Coder]` pour `K4miNoK4mi` et `[Player]` pour un nouveau marin ; les titres gagnés apparaissent ensuite. Préfixes natifs, sans rediffusion du chat ni interception des commandes Bloxd sans rapport.

## La borne solo

`npm run preview` sert la borne à l’adresse locale indiquée par le port (5173 par défaut ; `PORT` permet de le changer). **Aucun service Bloxd requis.** Flèches, ZQSD ou WASD pour courir, **Espace / E** pour l’ancre acquise, **Échap** pour la pause. Pavé tactile sur mobile. Le bouton **Échoppe** (ou la bourse) ouvre le comptoir. Le bouton **World Code** télécharge le script pour F8.

La borne utilise **le même contrôleur de manche, les mêmes fronts, collisions, abris, pièces et achats**. Son rendu en perspective et les mouvements de corps sont une approximation locale, pas le client Bloxd ; le carnet du navigateur reste dans `localStorage`, séparé de la DB du jeu. Pas de multijoueur web ni de compte à créer.

## Développer et vérifier

Node.js 20+ ; seul l’outil de build dépend d’esbuild. Rien à installer côté Bloxd.

```sh
npm ci
npm run build   # src/worldCode.js → world-code/worldCode.js
npm run check   # reconstruction en mémoire, comparaison exacte et limite F8
npm test        # règles, API simulée, course complète et exécution du bundle dans une VM isolée
npm run preview # facultatif, serveur de la borne
```

Modifier **`src/`**, pas le fichier généré. La CI vérifie le bundle livré et les tests à chaque push/PR. Le montage réel des meshes, les quotas de mobs, les chunks et la physique des impulsions restent à valider dans ton lobby : voir la [recette en jeu](docs/MOTEUR.md#recette-dans-un-vrai-lobby).

**Inspirations :** [Golf Rush](https://github.com/Souls-equal/Golf-Rush) pour le Shop et le bundle F8 testable, [Dungeon Break](https://github.com/Souls-equal/Dungeon-Break) pour les étapes guidées et le profil persistant, [Block Pirate](https://github.com/Souls-equal/block-pirate_v3) pour les guides et les rangs. Signatures des callbacks et options vérifiées dans la [référence Bloxd](https://github.com/Bloxdy/code-api).

Code : [Apache-2.0](LICENSE). Illustration du port générée pour ce projet ; police de la borne : [Press Start 2P, SIL OFL 1.1](preview/assets/font/OFL.txt).
