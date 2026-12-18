# Rivian

Véhicules Rivian : batterie, autonomie, verrouillage, climatisation, position.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Rivian** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et connectez-vous avec votre compte Rivian (celui de l'application mobile) :

- **E-mail Rivian** et **Mot de passe Rivian** ;
- **Code à usage unique** : Rivian peut envoyer un code par SMS ou e-mail à la première connexion. Saisissez-le, enregistrez à nouveau, puis vous pouvez vider le champ ;
- **Unité de distance** : kilomètres ou miles ;
- **Intervalle de rafraîchissement** : fréquence de lecture des véhicules (5 minutes par défaut). Lire trop souvent peut empêcher le véhicule de dormir et vider sa batterie.

Le bouton **Tester la connexion Rivian** vérifie la connexion et compte vos véhicules. Le mot de passe n'est jamais journalisé ; seuls les jetons de session sont conservés, dans le stockage privé de l'intégration.

## Utilisation

Vos véhicules apparaissent dans l'onglet de découverte : ajoutez-les. Chaque véhicule expose :

- niveau de batterie, autonomie, limite de charge ;
- état de charge et prise branchée ;
- ouvrants verrouillés (verrouillé seulement si tout l'est) ;
- état de la climatisation et température de l'habitacle ;
- compteur kilométrique et position (`latitude,longitude`).

## Scènes et tableaux de bord

**Déclencheurs** : _État de charge modifié_ (charge démarrée ou arrêtée) et _Verrouillage modifié_ (verrouillé ou déverrouillé), avec le véhicule et l'état comme filtres et le niveau de batterie comme variable. Un événement est envoyé par changement.

**Action** : _Rafraîchir un véhicule_ lit le véhicule immédiatement et renvoie batterie, autonomie, charge et verrouillage aux actions suivantes de la scène.

**Widget** : _Véhicule Rivian_ affiche en direct la batterie et l'autonomie, l'état de la charge, du verrouillage et de la climatisation, et un bouton de rafraîchissement.

## Limites

- Tout passe par le cloud Rivian (aucun accès local) ; l'intégration ne fonctionne que pour les comptes des pays où Rivian est présent (États-Unis et Canada).
- Les fonctions sont en **lecture seule** : verrouillage et climatisation ne peuvent pas encore être commandés depuis Gladys, car Rivian n'accepte ces commandes que d'une clé téléphone enrôlée.
- L'API de Rivian n'est pas documentée officiellement et peut changer sans préavis.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-rivian/issues).
