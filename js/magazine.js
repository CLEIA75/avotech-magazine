/*
 * Description du numero affiche par le lecteur.
 * Les pages sont lues dans le dossier pages/ sous la forme page-001.webp ... page-062.webp
 * (vignettes dans pages/vignettes/). Pour remplacer une page, il suffit de remplacer son
 * fichier WebP (et sa vignette) : rien d'autre a modifier.
 */
window.MAGAZINE = {
  titre: "AvoTech Magazine n°1 : La déontologie de l'avocat face aux défis du numérique",
  nbPages: 62,
  dossierPages: "pages/",
  dossierVignettes: "pages/vignettes/",
  largeurPage: 1400,
  hauteurPage: 1981,
  sommaire: [
    { titre: "Couverture", page: 1 },
    { titre: "Sommaire", page: 2 },
    { titre: "Édito", page: 3 },
    { titre: "Métavers, droit et avocats", page: 6 },
    { titre: "Les candidats sur le divan : Pierre Hoffman", page: 17 },
    { titre: "Les candidats sur le divan : Vanessa Bousardo", page: 23 },
    { titre: "Dossier sur l'article 111 : ils en parlent", page: 33 },
    { titre: "Billet d'humeur : « De quoi a-t-on peur ? »", page: 33, niveau: 2 },
    { titre: "Prise de parole de l'ACE sur le vote du CNB", page: 36, niveau: 2 },
    { titre: "La tribune d'Avotech", page: 43, niveau: 2 },
    { titre: "La tribune de l'incubateur du Barreau de Paris", page: 46, niveau: 2 },
    { titre: "L'avocat augmenté : on en parle ?", page: 50 },
    { titre: "L'avocat et la cybersécurité", page: 54 }
  ]
};
