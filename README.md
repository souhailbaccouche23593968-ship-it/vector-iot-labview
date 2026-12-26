# VECTOR IoT · Tableau de bord automobile

Un simulateur automobile développé avec **LabVIEW 2015** et une interface web en français. LabVIEW calcule la vitesse, le régime et le rapport engagé. Depuis le navigateur, on peut modifier six entrées du VI, provoquer une surchauffe, puis suivre la réaction du véhicule.

[![Face avant LabVIEW et tableau de bord web pendant le test d’accélération](apercu.jpg)](Demo_Vector_IoT_LabVIEW_2015.mp4)

**[Télécharger la démonstration vidéo](Demo_Vector_IoT_LabVIEW_2015.mp4?raw=true)** · 1 min 10 s · Full HD · Explications à l’écran

## Essayer le projet

Téléchargez le dépôt avec **Code → Download ZIP**, puis décompressez-le. Gardez ensemble le lanceur, la page HTML et le dossier `LabVIEW`.

| Mode | Prérequis | Démarrage |
| --- | --- | --- |
| Démo autonome | Navigateur récent | Ouvrez [index.html](index.html) **sur votre ordinateur**. Le navigateur simule le véhicule. |
| Connexion à LabVIEW | Windows, LabVIEW 2015 32 bits et .NET Framework 4.8 | Lancez `Connecter_LabVIEW.exe` et gardez sa console ouverte. La passerelle ouvre le VI et la page connectée. |
| Inspection du diagramme | LabVIEW 2015 | Ouvrez [Dashboard60_IoT.lvproj](LabVIEW/Dashboard60_IoT.lvproj), puis `Main_60_Connecte.vi`. |

En mode connecté, cherchez **VI connecté** dans la page ouverte par le lanceur. Si la page ne s’ouvre pas, utilisez l’adresse locale affichée dans la console. Son port change à chaque lancement. Fermez toute autre copie du VI avant de relancer la passerelle.

## Reproduire l’essai de la vidéo

| Temps vidéo | Manipulation | Résultat observé |
| --- | --- | --- |
| 00:04 | Réglez le capteur à 85 °C, attachez la ceinture et fermez la portière dans l’interface web. | Le VI est prêt (`READY`). |
| 00:10 | Dans LabVIEW, cliquez sur **Démarrer**, puis sur **Accélérer**. | Le VI passe en `RUN`. Les deux interfaces affichent les mesures. |
| 00:16 | Suivez la montée des rapports. | Lors de l’essai, le véhicule est passé de 0 à 100 km/h en **11,96 s de temps simulé**, avec quatre montées de rapport. |
| 00:34 | Dans **Diagnostic**, cliquez sur **Tester** à la ligne **Moteur**. | Le capteur passe à 115 °C. Le seuil de 110 °C est dépassé, le VI passe en `FAULT` et le véhicule ralentit. |
| 00:45 | Cliquez sur **Corriger** dans le navigateur. | La température revient à 85 °C. Le voyant s’éteint, mais le défaut reste mémorisé. |
| 00:49 | Cliquez sur **ACK** dans LabVIEW. | Le VI revient en `RUN`. Les nouvelles mesures apparaissent dans **Télémétrie**. |
| 01:01 | Cliquez sur **Arrêter**. | Le VI revient en `READY`. Le journal affiche les transitions. |

Pour terminer la session, utilisez **Quitter** sur la face avant, puis **Ctrl+C** dans la console de la passerelle.

## Architecture

Le diagramme principal utilise deux boucles parallèles et une file de messages typés. La boucle productrice traite les événements de la face avant. La boucle consommatrice lit les messages et exécute la machine à états. Les données sont regroupées dans des clusters et des définitions de type LabVIEW. Le calcul dans les VI est graphique, sans *Formula Node*.

```mermaid
flowchart LR
  subgraph LV["LabVIEW 2015 · Main_60_Connecte.vi"]
    P["Boucle 1 · Événements"] --> Q["Queue · Message.ctl"]
    Q --> C["Boucle 2 · Machine à états"]
    C --> I["Indicateurs"]
    S["Entrées des capteurs"] --> P
  end
  I -->|ActiveX| B["Passerelle C#"]
  B -->|HTTP local et JSON| W["Navigateur"]
  W -->|Réglages| B
  B -->|ActiveX| S
```

Les sept états déclarés sont `INIT`, `SPLASH`, `READY`, `RUN`, `FAULT`, `ERROR` et `SHUTDOWN`. L’état `ERROR` est réservé. Le cycle filmé est `READY → RUN → FAULT → RUN → READY`.

La passerelle écoute sur `127.0.0.1`. Le navigateur demande les mesures toutes les 200 ms et peut régler la température, la direction, la ceinture, la portière, l’ABS et le contact du feu de frein. Les commandes de conduite restent dans LabVIEW. La carte représente un parcours fictif. Le projet fonctionne sur un seul PC, sans capteur physique ni service cloud.

## Sources et tests

- [LabVIEW/](LabVIEW/) contient le projet, le VI principal, quatre sous-VI et cinq fichiers `.ctl`.
- [Passerelle.cs](Passerelle.cs) contient le code du lanceur Windows. [LIRE_MOI.txt](LIRE_MOI.txt) détaille sa compilation et le dépannage.
- [web/](web/) contient les sources HTML, CSS, JavaScript et SVG, ainsi que les tests.
- [Exemple_mesure_LabVIEW.json](Exemple_mesure_LabVIEW.json) est une trame enregistrée depuis le VI.

Depuis la racine du dépôt, avec Node.js 24 et sans dépendance npm, reconstruisez la page autonome puis exécutez les tests.

```sh
node web/build.cjs
node --test web/simulation.test.cjs web/integration.test.cjs
```

Ces tests couvrent le simulateur web, la réception des trames et la cohérence de l’interface. Pour vérifier les échanges ActiveX, reproduisez l’essai avec LabVIEW ouvert.
