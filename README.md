# Tsunami Run · La traversée du phare

![Une déferlante devant le phare du chenal](preview/assets/port.webp)

Un mini-jeu multijoueur pour **Bloxd.io**, jouable aussi en solo. Le phare est toujours en **`[8, 1, 300]`**. Pour y être classé, il faut rallier trois balises dans l’ordre, lire les fronts de mer et choisir entre changer de couloir, gagner un abri ou jeter son ancre.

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
| 1 · Les Dunes | `[-2, 1, 75]` | Balise bâbord, refuge et point de retour |
| 2 · L’Estacade | `[18, 1, 150]` | Balise tribord, refuge et point de retour |
| 3 · Le Brisant | `[-2, 1, 225]` | Dernière balise, à bâbord |
| Le phare | `[8, 1, 300]` | Arrivée dans un rayon de 4,5 blocs, après les trois balises |

À l’exception de la plaque, ce sont des **positions des pieds** : sol à `y=0`, deux blocs d’air au-dessus du quai et du départ. La digue fait 40 blocs de large (sol `x=-12…27`). Les bouées ont un rayon de 3,8 blocs, avec contrôle de hauteur : passer très haut ou dans un tunnel ne les valide pas. Sur ta carte, marque ces zones comme tu veux ; la flèche dorée les désigne aussi sans blocs spéciaux.

Sous la digue, prévois un passage libre pour les deux PNJ de vague à `x=-2` et `x=18`, au niveau `y=-4`, avec appui à `y=-5`. Le mesh attaché dépasse du plancher. Leur mouvement est piloté sur l’axe du chenal : pas de recherche de chemin vers une cible enterrée.

### Kit de construction facultatif

**`/ts construire confirmer` remplace des blocs. À réserver à une copie vide, pas à ta carte historique.** Sur la configuration livrée, son emprise est `x=-12…27`, `z=-16…310`, `y=-5…10`. Il pose le tablier, deux rails sous la piste, les marquages, trois escaliers/refuges et un petit phare. Il ne creuse pas de tunnel et n’aplanit pas le terrain ; l’espace du chenal doit être libre. Il n’existe pas d’annulation des blocs déjà posés.

Le chantier n’est possible qu’à quai, sans départ réservé. Il avance d’un petit rectangle par tick (256 blocs maximum), cède le tick si le budget moteur est bas, et interdit d’embarquer avant la fin. `/ts etat` indique l’avancement. Un arrêt, une erreur de pose ou le départ du bâtisseur interrompt le chantier. Seul `api.ownerDbId` comparé à l’identifiant **permanent** du joueur (ou un ID explicitement inscrit dans `BUILDERS`) l’autorise ; ni le pseudo ni le tag doré ne donnent ce droit.

## Une traversée

- **Embarquement :** 5 secondes pour rejoindre le même départ. Une inscription en pleine course réserve la **prochaine** marée ; le spectateur ne prend ni impulsion ni dégâts des vagues.
- **En mer :** 150 secondes pour toucher les trois balises puis le phare. La flèche bleue garde l’arrivée en vue, la flèche dorée vise la prochaine balise. Le panneau de droite montre distance, temps restant, ancre, sauvetages et danger le plus proche.
- **La mer monte :** la première houle laisse une voie libre ; la vitesse et la cadence montent avec l’avancée de la tête de course ou le temps écoulé. En gros temps puis en tempête, certaines vagues barrent les deux voies. Chaque front est annoncé avant d’apparaître devant les coureurs, puis descend vers le départ.
- **Éviter un choc :** change de voie, reste près d’une balise, monte les marches d’un refuge, ou utilise **Interagir** (E / clic droit / toucher selon l’appareil) pour t’ancrer. Immunité aux vagues pendant **1,6 s** ; prochaine activation **9 s** après la précédente. L’ancre ne protège pas d’une chute hors du chenal.
- **Naufrage :** sortir de la piste, tomber dans le vide ou subir un K.-O. consomme un sauvetage. Retour à la dernière balise validée (sinon au départ), santé rétablie si elle existe, 3 secondes de protection. Après **deux sauvetages**, le naufrage suivant termine la course sans médaille.
- **Arrivée :** classement dans l’ordre d’arrivée. Le premier n’arrête pas les autres. Quand il ne reste plus de coureur ou que le délai expire, le podium reste 8 secondes, puis le port rouvre. Les fronts sont retirés ; il faut réserver pour rejouer.

| Vague | Mesh `Light Blue Wave` | Épaisseur | Haut de la zone dangereuse¹ | Dégâts |
| --- | ---: | ---: | ---: | ---: |
| Houle (`small`) | ×1,30 | 1,5 | `y=3,20` | 10 |
| Déferlante (`medium`) | ×1,50 | 2 | `y=5,45` | 15 |
| Lame de fond (`large`) | ×1,95 | 2 | `y=8,00` | 20 |

¹ Hauteur des pieds sur la carte livrée. Chaque moitié fait 19,6 blocs de large, les centres sont espacés de 20. Un choc pousse vers le port (75 horizontal, 1,2 vertical). **Un front ne touche un marin qu’une fois**, même à cheval sur les deux meshes. Sans barre de santé, seule la poussée s’applique.

### Carnet, commandes et guides

Les arrivées, le meilleur chrono et les traversées sans choc ni sauvetage sont sauvegardés dans un carnet par joueur (`tsunami.log.v1`). Le grade passe de **Mousse** à **Matelot** (1 arrivée), **Pilote** (3), **Capitaine** (8), puis **Légende du phare** (20). Seules les arrivées classées comptent. Une DB indisponible laisse jouer en mémoire ; une lecture impossible ou une version inconnue n’est pas écrasée. Le **podium** est celui de la marée du lobby, pas un classement mondial.

| Commande | Action |
| --- | --- |
| `/ts jouer` · `/ts quitter` | Réserver une place / quitter la file ou la course |
| `/ts ancre` | Même action de protection qu’Interagir |
| `/ts aide` · `/ts carnet` · `/ts podium` | Règles, profil personnel, cinq premières arrivées |
| `/ts etat` | Phase, marins, fronts et PNJ gérés, chantier éventuel |
| `/ts construire` · `/ts construire confirmer` | Avertissement / construction explicite (propriétaire) |
| `/ts arreter` | Annuler la manche, la file et le chantier, sans effacer de blocs (propriétaire) |

`!ts …` dans le chat est l’alias des commandes. Le Maître du port porte toujours sa terre et sa dalle d’herbe ; la Vigie à tête de citrouille ouvre ton carnet. Leurs interactions sont locales et temporisées. Le chat conserve `[Owner][Coder]` pour `K4miNoK4mi` et `[Player]` pour un nouveau marin ; les titres gagnés apparaissent ensuite. Préfixes natifs, sans rediffusion du chat ni interception des commandes Bloxd sans rapport.

## La borne solo

`npm run preview` sert la borne à l’adresse locale indiquée par le port (5173 par défaut ; `PORT` permet de le changer). **Aucun service Bloxd requis.** Flèches, ZQSD ou WASD pour courir, **Espace / E** pour l’ancre, **Échap** pour la pause. Pavé tactile sur mobile. Le bouton **World Code** télécharge le script pour F8.

La borne utilise **le même contrôleur de manche, les mêmes fronts, collisions, refuges et règles de score**. Son rendu en perspective et les mouvements de corps sont une approximation locale, pas le client Bloxd ; le carnet du navigateur reste dans `localStorage`, séparé de la DB du jeu. Pas de multijoueur web ni de compte à créer.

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
