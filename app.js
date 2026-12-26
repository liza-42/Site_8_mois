// 1. Modèle de données
class Personnage {
  constructor(id, nom, race, citation) {
    this.id = id;
    this.nom = nom;
    this.race = race;
    this.citation = citation;
  }

  correspond(texte, raceChoisie) {
    const okRace = raceChoisie === "" || this.race === raceChoisie;
    const terme = texte.trim().toLowerCase();
    const okTexte =
      terme === "" ||
      this.nom.toLowerCase().includes(terme) ||
      this.citation.toLowerCase().includes(terme);
    return okRace && okTexte;
  }
}

const PERSONNAGES_SECOURS = [
  new Personnage(1, "Frodon Sacquet", "Hobbit", "Je veux bien prendre l'Anneau... mais je ne connais pas le chemin."),
  new Personnage(2, "Sam Gamegie", "Hobbit", "Je ne peux pas porter l'Anneau pour vous, mais je peux vous porter."),
  new Personnage(3, "Gandalf le Gris", "Maiar", "Un magicien n'est jamais en retard, ni en avance."),
  new Personnage(4, "Aragorn", "Human", "Pour Frodon."),
  new Personnage(5, "Legolas", "Elf", "Ils ont pris un petit Hobbit."),
  new Personnage(6, "Gimli", "Dwarf", "Personne ne lance un Nain !"),
];

// 2. Persistance sécurisée (localStorage + JSON)
const CLE_FAVORIS = "lotr_8mois_favoris";

function lireListe(cle) {
  try {
    const brut = localStorage.getItem(cle);
    if (!brut) return [];
    const parsed = JSON.parse(brut);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function basculerFavori(id) {
  const idStr = String(id);
  const courant = lireListe(CLE_FAVORIS).map(String);
  const existe = courant.includes(idStr);
  const suivant = existe
    ? courant.filter((x) => x !== idStr)
    : [...courant, idStr];
  try {
    localStorage.setItem(CLE_FAVORIS, JSON.stringify(suivant));
  } catch {
    // Quota plein ou stockage bloqué : on n'interrompt pas l'interface
  }
  return suivant;
}


// 4. Références DOM (valides grâce à defer)
const formFiltres = document.querySelector("#form-filtres");
const champRecherche = document.querySelector("#recherche");
const selectRace = document.querySelector("#filtre-race");
const etatCatalogue = document.querySelector("#etat-catalogue");
const grilleCartes = document.querySelector("#grille-cartes");
const aucunResultat = document.querySelector("#aucun-resultat");
const modeleCarte = document.querySelector("#modele-carte");
const caseFavoris = document.querySelector("#filtre-favoris");
const boutonReinitialiserFiltres = document.querySelector("#btn-reinitialiser-filtres");

let catalogue = [];
const TAILLE_LOT = 12;
let limiteAffichage = TAILLE_LOT;
const boutonChargerPlus = document.querySelector("#btn-charger-plus");


function creerCarte(personnage, favoris) {
  const fragment = modeleCarte.content.cloneNode(true);
  const estFavori = favoris.includes(personnage.id);

  fragment.querySelector(".carte-titre").textContent = personnage.nom;
  fragment.querySelector(".carte-meta").textContent =
    `${personnage.race} — « ${personnage.citation} »`;

  const bouton = fragment.querySelector(".btn-favori");
  bouton.dataset.id = String(personnage.id);
  bouton.setAttribute("aria-pressed", String(estFavori));
  bouton.textContent = estFavori ? "Dans les favoris" : "Ajouter aux favoris";

  return fragment;
}

function afficherCatalogue() {
  const favoris = lireListe(CLE_FAVORIS).map(String);
  const favorisUniquement = caseFavoris.checked;

  const selection = catalogue.filter((p) => {
    const okCriteres = p.correspond(champRecherche.value, selectRace.value);
    const okFavori = !favorisUniquement || favoris.includes(String(p.id));
    return okCriteres && okFavori;
  });

  const visibles = selection.slice(0, limiteAffichage);
  const elements = visibles.map((p) => creerCarte(p, favoris));
  grilleCartes.replaceChildren(...elements);

  aucunResultat.hidden = selection.length > 0;
  boutonChargerPlus.hidden = visibles.length >= selection.length;

  etatCatalogue.textContent =
    `${visibles.length} sur ${selection.length} personnage(s) affiché(s) — ${favoris.length} favori(s).`;
}


// 5. Délégation d'événements sur la grille (1 seul écouteur)
grilleCartes.addEventListener("click", (event) => {
  const bouton = event.target.closest(".btn-favori");
  if (!bouton || !grilleCartes.contains(bouton)) return;

  const id = bouton.dataset.id?.trim();
  if (!id) return;

  basculerFavori(id);
  afficherCatalogue();
});


boutonReinitialiserFiltres.addEventListener("click", () => {
  champRecherche.value = "";
  selectRace.value = "";
  caseFavoris.checked = false;

  reinitialiserLimiteEtAfficher();
  etatCatalogue.textContent = `Filtres réinitialisés — ${etatCatalogue.textContent}`;
  champRecherche.focus();
});

boutonChargerPlus.addEventListener("click", () => {
  limiteAffichage += TAILLE_LOT;
  afficherCatalogue();
});

function reinitialiserLimiteEtAfficher() {
  limiteAffichage = TAILLE_LOT;
  afficherCatalogue();
}

formFiltres.addEventListener("input", reinitialiserLimiteEtAfficher);
formFiltres.addEventListener("change", reinitialiserLimiteEtAfficher);


const API_LOTR = "https://the-one-api.dev/v2"; //
const CLE_TOKEN_API = "lotr_8mois_api_token";

function lireTokenApi() {
  try {
    return (localStorage.getItem(CLE_TOKEN_API) ?? "").trim();
  } catch {
    return "";
  }
}

async function appelerApi(chemin) {
  const token = lireTokenApi();
  const headers = { Accept: "application/json" };

  if (token) {
    headers.Authorization = `Bearer ${token}`; //
  }

  const reponse = await fetch(`${API_LOTR}${chemin}`, {
    headers,
    signal: AbortSignal.timeout(5000),
  });

  let donnees = null;
  try {
    donnees = await reponse.json();
  } catch {
    donnees = null;
  }

  if (!reponse.ok) {
    const err = new Error(donnees?.message ?? `Erreur HTTP ${reponse.status}.`);
    err.status = reponse.status;
    throw err;
  }

  return donnees;
}

async function chargerCatalogue() {
  etatCatalogue.textContent = "Chargement depuis l'API...";
  const token = lireTokenApi();

  try {
    if (token) {
      const data = await appelerApi("/character?limit=60"); //
      if (!Array.isArray(data?.docs) || data.docs.length === 0) {
        throw new Error("Réponse API vide.");
      }
      catalogue = data.docs.map(
        (doc, i) =>
          new Personnage(
            String(doc._id ?? `api-${i}`),
            doc.name ?? "Inconnu",
            doc.race ?? "Autre",
            doc.realm ? `Royaume : ${doc.realm}` : "Compagnon des Terres du Milieu."
          )
      );
      etatCatalogue.textContent = "Personnages chargés depuis The One API.";
    } else {
      const data = await appelerApi("/book"); // seul endpoint public
      if (!Array.isArray(data?.docs) || data.docs.length === 0) {
        throw new Error("Réponse /book vide.");
      }
      catalogue = data.docs.map(
        (doc, i) =>
          new Personnage(
            String(doc._id ?? `book-${i}`),
            doc.name ?? "Livre",
            "Livre",
            "Édition originale (ajoute un token pour les personnages)."
          )
      );
      etatCatalogue.textContent = "Livres chargés sans token (aperçu).";
    }
  } catch (erreur) {
    catalogue = PERSONNAGES_SECOURS.map(
      (p) => new Personnage(String(p.id), p.nom, p.race, p.citation)
    );
    etatCatalogue.textContent =
      `API indisponible (${erreur.message}) — catalogue local actif.`;
  }

  afficherCatalogue();
}


chargerCatalogue();



// Passons à The Penthouse hihi ----------------------------------------------------------------
const etatPenthouse = document.querySelector("#etat-penthouse");
const grillePenthouse = document.querySelector("#grille-penthouse");
const modeleCartePenthouse = document.querySelector("#modele-carte-penthouse");

let cataloguePenthouse = [];
const CLE_FAVORIS_PENTHOUSE = "penthouse_8mois_favoris";

class PersonnagePenthouse {
  constructor({ id, nom, image, role, quote }) {
    this.id = String(id);
    this.nom = nom || "Inconnu";
    this.image = image || "";
    this.role = role || "Personnage";
    this.quote = quote || "";
  }
}

const API_PENTHOUSE = "./data/penthouse.json";
const SECOURS_PENTHOUSE = [
  new PersonnagePenthouse({
    id: "ph-su-ryeon",
    nom: "Shim Su-ryeon",
    image: "images/penthouse/su-ryeon.jpg",
    role: "Main",
    quote: "Je vais tout leur reprendre, jusqu'à la dernière miette.",
  }),
];

function traduireRolePenthouse(role) {
  if (role === "Main") return "Personnage principal";
  if (role === "Supporting") return "Personnage secondaire";
  return role || "Personnage";
}

function creerCartePenthouse(personnage, favoris) {
  const fragment = modeleCartePenthouse.content.cloneNode(true);
  const estFavori = favoris.includes(personnage.id);

  const img = fragment.querySelector(".carte-img");
  if (personnage.image) {
    img.src = personnage.image;
    img.alt = `Portrait de ${personnage.nom}`;
    img.addEventListener("error", () => {
      img.hidden = true;
    }, { once: true });
  } else {
    img.hidden = true;
  }

  fragment.querySelector(".carte-titre").textContent = personnage.nom;
  fragment.querySelector(".carte-role").textContent =
    `Rôle : ${traduireRolePenthouse(personnage.role)}`;

  const citation = fragment.querySelector(".carte-citation");
  if (citation) {
    if (personnage.quote) {
      citation.textContent = `« ${personnage.quote} »`;
    } else {
      citation.hidden = true;
    }
  }

  const bouton = fragment.querySelector(".btn-favori");
  bouton.dataset.id = personnage.id;
  bouton.setAttribute("aria-pressed", String(estFavori));
  bouton.textContent = estFavori ? "Dans les favoris" : "Ajouter aux favoris";

  return fragment;
}

grillePenthouse?.addEventListener("click", (event) => {
  const bouton = event.target.closest(".btn-favori");
  if (!bouton || !grillePenthouse.contains(bouton)) return;

  const id = bouton.dataset.id?.trim();
  if (!id) return;

  const courant = lireListe(CLE_FAVORIS_PENTHOUSE).map(String);
  const existe = courant.includes(id);
  const suivant = existe
    ? courant.filter((x) => x !== id)
    : [...courant, id];

  try {
    localStorage.setItem(CLE_FAVORIS_PENTHOUSE, JSON.stringify(suivant));
  } catch {
    // Stockage bloqué
  }

  afficherCataloguePenthouse();
});

function afficherCataloguePenthouse() {
  if (!grillePenthouse || !modeleCartePenthouse) return;

  const favoris = lireListe(CLE_FAVORIS_PENTHOUSE).map(String);
  const elements = cataloguePenthouse.map((personnage) =>
    creerCartePenthouse(personnage, favoris)
  );
  grillePenthouse.replaceChildren(...elements);
}

async function chargerCataloguePenthouse() {
  if (etatPenthouse) {
    etatPenthouse.textContent = "Chargement des personnages de The Penthouse (local)...";
  }

  try {
    const reponse = await fetch(API_PENTHOUSE, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      throw new Error(donnees?.message ?? `Erreur HTTP ${reponse.status}`);
    }

    const liste = Array.isArray(donnees?.results) ? donnees.results : [];
    if (liste.length === 0) throw new Error("JSON Penthouse vide.");

    cataloguePenthouse = liste.slice(0, 24).map((doc, i) =>
      new PersonnagePenthouse({
        id: doc.id ?? `ph-${i}`,
        nom: doc.name,
        image: nettoyerUrlImage(doc.img ?? ""),
        role: doc.role,
        quote: doc.quote,
      })
    );

    if (etatPenthouse) {
      etatPenthouse.textContent = `${cataloguePenthouse.length} personnages de The Penthouse chargés.`;
    }
  } catch (erreur) {
    cataloguePenthouse = [...SECOURS_PENTHOUSE];
    if (etatPenthouse) {
      etatPenthouse.textContent = `Catalogue The Penthouse indisponible (${erreur.message}) — secours actif.`;
    }
  }

  afficherCataloguePenthouse();
}

chargerCataloguePenthouse();



// Passons à AOT hihi ----------------------------------------------------------------
// succès via un json file parce que les api font du cacaaaaaa
const etatAot = document.querySelector("#etat-aot");
const grilleAot = document.querySelector("#grille-aot");
const modeleCarteAot = document.querySelector("#modele-carte-aot");

let catalogueAot = [];
const CLE_FAVORIS_AOT = "aot_8mois_favoris";

class PersonnageAot {
  constructor({ id, nom, image, role }) {
    this.id = String(id);
    this.nom = nom || "Inconnu";
    this.image = image || "";
    this.role = role || "Personnage";
  }
}

const API_AOT_JIKAN = "https://api.jikan.moe/v4/anime/16498/characters";
const API_AOT = "./data/aot.json";

const SECOURS_AOT = [new PersonnageAot({ id: "aot-1", nom: "Eren Yeager", image: "", role: "Main", }), ];

function traduireRoleAot(role) {
  if (role === "Main") return "Personnage principal";
  if (role === "Supporting") return "Personnage secondaire";
  return role || "Personnage";
}

function creerCarteAot(personnage, favoris) {
  const fragment = modeleCarteAot.content.cloneNode(true);
  const estFavori = favoris.includes(personnage.id);

  const img = fragment.querySelector(".carte-img");
  if (personnage.image) {
    img.src = personnage.image;
    img.alt = `Portrait de ${personnage.nom}`;
    img.addEventListener("error", () => {
      img.hidden = true;
    }, { once: true });
  } else {
    img.hidden = true;
  }

  fragment.querySelector(".carte-titre").textContent = personnage.nom;
  fragment.querySelector(".carte-role").textContent =
    `Rôle : ${traduireRoleAot(personnage.role)}`;

  const bouton = fragment.querySelector(".btn-favori");
  bouton.dataset.id = personnage.id;
  bouton.setAttribute("aria-pressed", String(estFavori));
  bouton.textContent = estFavori ? "Dans les favoris" : "Ajouter aux favoris";

  return fragment;
}


grilleAot?.addEventListener("click", (event) => {
  const bouton = event.target.closest(".btn-favori");
  if (!bouton || !grilleAot.contains(bouton)) return;

  const id = bouton.dataset.id?.trim();
  if (!id) return;

  const courant = lireListe(CLE_FAVORIS_AOT).map(String);
  const existe = courant.includes(id);
  const suivant = existe
    ? courant.filter((x) => x !== id)
    : [...courant, id];

  try {
    localStorage.setItem(CLE_FAVORIS_AOT, JSON.stringify(suivant));
  } catch {
    // Stockage bloqué
  }

  afficherCatalogueAot();
});

function nettoyerUrlImage(url) {
  if (!url || typeof url !== "string") return "";
  return url.split("/revision/")[0].trim();
}

function afficherCatalogueAot() {
  if (!grilleAot || !modeleCarteAot) return;

  const favoris = lireListe(CLE_FAVORIS_AOT).map(String);
  const elements = catalogueAot.map((personnage) =>
    creerCarteAot(personnage, favoris)
  );
  grilleAot.replaceChildren(...elements);
}

async function chargerCatalogueAot() {
  etatAot.textContent = "Chargement des personnages AOT (local)...";

  try {
    const reponse = await fetch(API_AOT, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });

    const donnees = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      throw new Error(donnees?.message ?? `Erreur HTTP ${reponse.status}`);
    }

    const liste = Array.isArray(donnees?.results) ? donnees.results : [];
    if (liste.length === 0) throw new Error("JSON AOT vide.");

    catalogueAot = liste.slice(0, 24).map((doc, i) =>
      new PersonnageAot({
        id: doc.id ?? `aot-${i}`,
        nom: doc.name,
        image: nettoyerUrlImage(doc.img ?? ""),
        role: doc.role,
      })
    );

    etatAot.textContent = `${catalogueAot.length} personnages AOT chargés.`;
  } catch (erreur) {
    catalogueAot = [...SECOURS_AOT];
    etatAot.textContent = `Catalogue AOT indisponible (${erreur.message}) — secours actif.`;
  }

  afficherCatalogueAot();
}



chargerCatalogueAot();

// 7. Parchemin des 8 mois : formulaire, validation et suppression
const CLE_MOTS = "lotr_8mois_mots";
const formMot = document.querySelector("#form-mot");
const champAuteur = document.querySelector("#auteur");
const champTexteMot = document.querySelector("#texte-mot");
const boutonEnvoyerMot = document.querySelector("#btn-envoyer-mot");
const etatMot = document.querySelector("#etat-mot");
const listeMots = document.querySelector("#liste-mots");

function afficherErreurChamp(champ, message) {
  const zoneErreur = document.querySelector(`#${champ.id}-erreur`);
  zoneErreur.textContent = message;
  zoneErreur.hidden = message === "";
  champ.setAttribute("aria-invalid", String(message !== ""));
}

function messageErreurChamp(champ) {
  if (champ.validity.valueMissing) {
    return "Ce champ est obligatoire pour écrire le mot.";
  }
  return "";
}

function verifierFormMot() {
  let premierInvalide = null;
  const champs = [champAuteur, champTexteMot];

  for (const champ of champs) {
    const message = messageErreurChamp(champ);
    afficherErreurChamp(champ, message);
    if (message !== "" && premierInvalide === null) {
      premierInvalide = champ;
    }
  }

  if (premierInvalide !== null) {
    premierInvalide.focus();
    return false;
  }
  return true;
}

function sauvegarderMots(mots) {
  try {
    localStorage.setItem(CLE_MOTS, JSON.stringify(mots));
  } catch {
    // Stockage indisponible : on garde l'affichage courant
  }
}

function afficherMots() {
  const mots = lireListe(CLE_MOTS);
  const fragments = mots.map((mot) => {
    const li = document.createElement("li");
    li.className = "carte";

    const texte = document.createElement("p");
    texte.textContent = `« ${mot.texte} » — ${mot.auteur}`;

    const boutonSuppr = document.createElement("button");
    boutonSuppr.type = "button";
    boutonSuppr.className = "btn-favori";
    boutonSuppr.dataset.id = String(mot.id);
    boutonSuppr.textContent = "Supprimer";

    li.append(texte, boutonSuppr);
    return li;
  });

  listeMots.replaceChildren(...fragments);
}

async function simulerEnregistrementMot(payload) {
  await new Promise((resolve) => setTimeout(resolve, 400));
  return {
    id: Date.now(),
    auteur: payload.auteur,
    texte: payload.texte,
  };
}

formMot.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!verifierFormMot()) return;

  const payload = {
    auteur: champAuteur.value.trim(),
    texte: champTexteMot.value.trim(),
  };

  boutonEnvoyerMot.disabled = true;
  etatMot.textContent = "Inscription sur le parchemin...";

  try {
    const nouveauMot = await simulerEnregistrementMot(payload);
    const mots = lireListe(CLE_MOTS);
    sauvegarderMots([nouveauMot, ...mots]);
    afficherMots();
    formMot.reset();
    etatMot.textContent = "Mot ajouté avec succès.";
  } catch (erreur) {
    etatMot.textContent = erreur.message || "Impossible d'enregistrer le mot.";
  } finally {
    boutonEnvoyerMot.disabled = false;
  }
});

// Délégation pour supprimer un mot
listeMots.addEventListener("click", (event) => {
  const bouton = event.target.closest("button[data-id]");
  if (!bouton || !listeMots.contains(bouton)) return;

  const id = Number(bouton.dataset.id);
  const mots = lireListe(CLE_MOTS).filter((m) => m.id !== id);
  sauvegarderMots(mots);
  afficherMots();
  etatMot.textContent = "Mot supprimé.";
});

afficherMots();


