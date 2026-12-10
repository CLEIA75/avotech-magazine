/*
 * Lecteur du magazine AvoTech : pages qui se tournent (StPageFlip, licence MIT),
 * double page sur ordinateur, page simple sur téléphone, couverture seule à droite.
 * Les pages sont chargées au fil de la lecture depuis le dossier pages/.
 */
(function () {
  "use strict";

  var M = window.MAGAZINE;
  var N = M.nbPages;
  var RATIO = M.largeurPage / M.hauteurPage;
  var AUTOUR = 4; // pages préchargées de part et d'autre

  function $(id) { return document.getElementById(id); }
  function borne(n, a, b) { return Math.min(b, Math.max(a, n)); }
  function num(n) { return String(n).padStart(3, "0"); }
  function fichier(n) { return M.dossierPages + "page-" + num(n) + ".webp"; }
  function vignette(n) { return M.dossierVignettes + "page-" + num(n) + ".webp"; }

  var scene = $("scene");
  var support = $("support");
  var compteur = $("compteur");
  var glissiere = $("glissiere");
  var voile = $("voile");

  var livre = null;
  var mode = null;          // "double" ou "simple"
  var etat = "read";        // état renvoyé par StPageFlip
  var pageCourante = lirePageAdresse() || 1;
  var adresseInitiale = !!location.hash;
  var mouvement = false;

  /* ---------- Adresse #page=17 ---------- */
  function lirePageAdresse() {
    var m = location.hash.match(/page=(\d+)/);
    if (!m) return null;
    return borne(parseInt(m[1], 10) || 1, 1, N);
  }
  function ecrireAdresse(n) {
    if (!adresseInitiale && n === 1 && !location.hash) return;
    var h = "#page=" + n;
    try { if (location.hash !== h) history.replaceState(null, "", h); } catch (err) { /* adresse non modifiable ici */ }
  }

  /* ---------- Géométrie ---------- */
  function pagesVisibles(n, m) {
    if (m === "simple" || n === 1) return [n];
    var debut = n % 2 === 0 ? n : n - 1;
    return debut + 1 <= N ? [debut, debut + 1] : [debut];
  }
  function visibles() {
    var n = livre ? livre.getCurrentPageIndex() + 1 : pageCourante;
    return pagesVisibles(n, mode);
  }
  function dimensions() {
    var cs = getComputedStyle(scene);
    var w = scene.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var h = scene.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var hDouble = Math.min(h, w / (2 * RATIO));
    var hSimple = Math.min(h, w / RATIO);
    var m = (w >= 560 && hDouble >= 0.75 * hSimple) ? "double" : "simple";
    var hp = Math.max(120, Math.floor(m === "double" ? hDouble : hSimple));
    var lp = Math.floor(hp * RATIO);
    return { mode: m, largeur: m === "double" ? 2 * lp : lp, hauteur: Math.round(lp / RATIO) };
  }

  /* ---------- Chargement progressif des images ---------- */
  function charger(n) {
    if (n < 1 || n > N) return;
    var imgs = support.querySelectorAll('.page[data-page="' + n + '"] img[data-src]');
    Array.prototype.forEach.call(imgs, function (img) {
      var fin = function () {
        img.classList.add("est-charge");
        if (img.parentNode) img.parentNode.classList.add("est-charge");
      };
      img.addEventListener("load", fin, { once: true });
      img.addEventListener("error", fin, { once: true });
      img.src = img.getAttribute("data-src");
      img.removeAttribute("data-src");
    });
  }
  function chargerAutour(vis) {
    vis.forEach(charger);
    for (var d = 1; d <= AUTOUR; d++) {
      charger(vis[vis.length - 1] + d);
      charger(vis[0] - d);
    }
  }

  /* ---------- Construction du livre ---------- */
  function construire(depart) {
    var d = dimensions();
    mode = d.mode;
    support.style.width = d.largeur + "px";
    support.style.height = d.hauteur + "px";

    var conteneur = document.createElement("div");
    conteneur.className = "livre";
    conteneur.id = "livre";
    var pages = [];
    for (var n = 1; n <= N; n++) {
      var p = document.createElement("div");
      p.className = "page";
      p.setAttribute("data-page", n);
      if (n === 1 || n === N) p.setAttribute("data-density", "hard");
      var img = document.createElement("img");
      img.alt = "Page " + n + " sur " + N;
      img.decoding = "async";
      img.draggable = false;
      img.setAttribute("data-src", fichier(n));
      p.appendChild(img);
      conteneur.appendChild(p);
      pages.push(p);
    }
    support.appendChild(conteneur);

    livre = new St.PageFlip(conteneur, {
      width: M.largeurPage / 2,
      height: M.hauteurPage / 2,
      size: "stretch",
      // seuil de bascule page simple / double page : piloté par dimensions()
      minWidth: mode === "simple" ? 100000 : 50,
      maxWidth: 4000,
      minHeight: 50,
      maxHeight: 6000,
      showCover: true,
      usePortrait: true,
      autoSize: true,
      drawShadow: true,
      maxShadowOpacity: 0.45,
      flippingTime: 750,
      startPage: depart - 1,
      mobileScrollSupport: true,
      swipeDistance: 30,
      disableFlipByClick: true,
      showPageCorners: true
    });

    // la bibliothèque émet « flip » pendant son démarrage (page 0) : on l'ignore jusqu'à « init »
    var pret = false;
    livre.on("init", function (e) {
      pret = true;
      var ch = $("chargement");
      if (ch) ch.remove();
      apresChangement(e.data.page);
    });
    livre.on("flip", function (e) { if (pret) apresChangement(e.data); });
    livre.on("changeState", function (e) {
      etat = e.data;
      if (etat === "flipping" || etat === "user_fold") mouvement = true;
      support.classList.toggle("en-mouvement", etat === "user_fold");
    });

    chargerAutour(pagesVisibles(depart, mode));
    livre.loadFromHTML(pages);
    // la bibliothèque impose une largeur minimale : la taille est déjà calculée ici
    conteneur.style.minWidth = "";
    conteneur.style.minHeight = "";
  }

  function reconstruire() {
    var n = pageCourante;
    if (livre) {
      try { livre.destroy(); } catch (err) { /* livre déjà retiré */ }
    }
    livre = null;
    var ancien = $("livre");
    if (ancien) ancien.remove();
    construire(n);
  }

  function surRedimensionnement() {
    if (!livre) return;
    var d = dimensions();
    if (d.mode !== mode) { reconstruire(); return; }
    support.style.width = d.largeur + "px";
    support.style.height = d.hauteur + "px";
    if (!$("zoom").hidden) appliquerEchelle();
  }
  // enregistré avant celui de StPageFlip : le support est redimensionné avant son recalcul
  window.addEventListener("resize", surRedimensionnement);

  /* ---------- Interface ---------- */
  function apresChangement(index) {
    var vis = pagesVisibles(index + 1, mode);
    if (vis.indexOf(pageCourante) === -1) pageCourante = vis[0];
    var premiere = vis[0], derniere = vis[vis.length - 1];

    if (vis.length === 2) {
      compteur.textContent = premiere + "–" + derniere + " / " + N;
      compteur.setAttribute("aria-label", "Pages " + premiere + " et " + derniere + " sur " + N);
    } else {
      compteur.textContent = premiere + " / " + N;
      compteur.setAttribute("aria-label", "Page " + premiere + " sur " + N);
    }
    glissiere.value = pageCourante;
    glissiere.setAttribute("aria-valuetext", "Page " + pageCourante + " sur " + N);

    var debut = premiere <= 1, fin = derniere >= N;
    ["btn-premiere", "btn-prec", "fleche-prec"].forEach(function (id) { $(id).disabled = debut; });
    ["btn-derniere", "btn-suiv", "fleche-suiv"].forEach(function (id) { $(id).disabled = fin; });

    ecrireAdresse(pageCourante);
    marquerSommaire(derniere);
    marquerVignettes(vis);
    chargerAutour(vis);
  }

  function allerA(n) {
    n = borne(n, 1, N);
    pageCourante = n;
    if (!livre) return;
    var actuelle = livre.getCurrentPageIndex() + 1;
    if (pagesVisibles(actuelle, mode).indexOf(n) !== -1) { apresChangement(actuelle - 1); return; }
    chargerAutour(pagesVisibles(n, mode));
    if (etat === "read" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      var avant = livre.getCurrentPageIndex();
      try { livre.flip(n - 1, n - 1 < avant ? "top" : "bottom"); } catch (err) { /* repli ci-dessous */ }
      setTimeout(function () {
        if (livre && livre.getCurrentPageIndex() === avant && etat === "read") {
          livre.turnToPage(n - 1);
          apresChangement(n - 1);
        }
      }, 1100);
    } else {
      livre.turnToPage(n - 1);
      apresChangement(n - 1);
    }
  }
  function suivante() {
    if (!livre) return;
    var vis = visibles();
    if (vis[vis.length - 1] >= N) return;
    chargerAutour(pagesVisibles(vis[vis.length - 1] + 1, mode));
    livre.flipNext("bottom");
  }
  function precedente() {
    if (!livre) return;
    var vis = visibles();
    if (vis[0] <= 1) return;
    var cible = vis[0] - 1;
    chargerAutour(pagesVisibles(cible, mode));
    var avant = livre.getCurrentPageIndex();
    // flipPrev de StPageFlip 2.0.7 reste parfois sans effet : on tourne vers la page voulue,
    // puis on vérifie, et on y va directement si l'animation n'a rien fait.
    if (etat === "read" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try { livre.flip(cible - 1, "top"); } catch (err) { /* repli ci-dessous */ }
      setTimeout(function () {
        if (livre && livre.getCurrentPageIndex() === avant && etat === "read") {
          livre.turnToPage(cible - 1);
          apresChangement(cible - 1);
        }
      }, 1100);
    } else {
      livre.turnToPage(cible - 1);
      apresChangement(cible - 1);
    }
  }

  $("btn-suiv").addEventListener("click", suivante);
  $("fleche-suiv").addEventListener("click", suivante);
  $("btn-prec").addEventListener("click", precedente);
  $("fleche-prec").addEventListener("click", precedente);
  $("btn-premiere").addEventListener("click", function () { allerA(1); });
  $("btn-derniere").addEventListener("click", function () { allerA(N); });

  glissiere.max = N;
  glissiere.addEventListener("input", function () {
    compteur.textContent = glissiere.value + " / " + N;
  });
  glissiere.addEventListener("change", function () { allerA(parseInt(glissiere.value, 10)); });

  window.addEventListener("hashchange", function () {
    var n = lirePageAdresse();
    if (n && n !== pageCourante) allerA(n);
  });

  /* ---------- Sommaire ---------- */
  var listeSommaire = $("liste-sommaire");
  M.sommaire.forEach(function (entree, i) {
    var li = document.createElement("li");
    if (entree.niveau === 2) li.className = "niveau-2";
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("data-index", i);
    b.setAttribute("aria-label", entree.titre + ", page " + entree.page);
    b.innerHTML = '<span class="sommaire__titre"></span><span class="sommaire__page"></span>';
    b.firstChild.textContent = entree.titre;
    b.lastChild.textContent = "p. " + entree.page;
    b.addEventListener("click", function () { fermerPanneaux(); allerA(entree.page); });
    li.appendChild(b);
    listeSommaire.appendChild(li);
  });
  function marquerSommaire(derniereVisible) {
    var actif = -1;
    M.sommaire.forEach(function (e, i) { if (e.page <= derniereVisible) actif = i; });
    Array.prototype.forEach.call(listeSommaire.querySelectorAll("button"), function (b) {
      if (parseInt(b.getAttribute("data-index"), 10) === actif) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
  }

  /* ---------- Vignettes ---------- */
  var listeVignettes = $("liste-vignettes");
  for (var v = 1; v <= N; v++) {
    (function (n) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-page", n);
      b.setAttribute("aria-label", "Aller à la page " + n);
      var img = document.createElement("img");
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      img.width = 130;
      img.height = 184;
      img.src = vignette(n);
      var s = document.createElement("span");
      s.textContent = n;
      b.appendChild(img);
      b.appendChild(s);
      b.addEventListener("click", function () { fermerPanneaux(); allerA(n); });
      li.appendChild(b);
      listeVignettes.appendChild(li);
    })(v);
  }
  function marquerVignettes(vis) {
    Array.prototype.forEach.call(listeVignettes.querySelectorAll("button"), function (b) {
      var n = parseInt(b.getAttribute("data-page"), 10);
      if (vis.indexOf(n) !== -1) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
  }

  /* ---------- Panneaux ---------- */
  var panneauOuvert = null, focusAvant = null;
  function ouvrirPanneau(id, bouton) {
    if (panneauOuvert === id) { fermerPanneaux(); return; }
    fermerPanneaux(true);
    var p = $(id);
    p.hidden = false;
    voile.hidden = false;
    bouton.setAttribute("aria-expanded", "true");
    panneauOuvert = id;
    focusAvant = bouton;
    var cible = p.querySelector('[aria-current="true"]') || p.querySelector(".sommaire button, .vignettes button");
    if (cible) {
      cible.focus({ preventScroll: true });
      cible.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }
  function fermerPanneaux(sansFocus) {
    ["panneau-sommaire", "panneau-vignettes"].forEach(function (id) { $(id).hidden = true; });
    $("btn-sommaire").setAttribute("aria-expanded", "false");
    $("btn-vignettes").setAttribute("aria-expanded", "false");
    voile.hidden = true;
    if (panneauOuvert && !sansFocus && focusAvant) focusAvant.focus();
    panneauOuvert = null;
  }
  $("btn-sommaire").addEventListener("click", function () { ouvrirPanneau("panneau-sommaire", this); });
  $("btn-vignettes").addEventListener("click", function () { ouvrirPanneau("panneau-vignettes", this); });
  voile.addEventListener("click", function () { fermerPanneaux(); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-fermer]"), function (b) {
    b.addEventListener("click", function () { fermerPanneaux(); });
  });

  /* ---------- Plein écran ---------- */
  var btnPE = $("btn-plein-ecran");
  var racine = document.documentElement;
  var peDisponible = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (!peDisponible) btnPE.hidden = true;
  function estPleinEcran() { return document.fullscreenElement || document.webkitFullscreenElement; }
  btnPE.addEventListener("click", function () {
    if (estPleinEcran()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      var r = (racine.requestFullscreen || racine.webkitRequestFullscreen).call(racine);
      if (r && r.catch) r.catch(function () {});
    }
  });
  function majPleinEcran() {
    var pe = !!estPleinEcran();
    btnPE.setAttribute("aria-label", pe ? "Quitter le plein écran" : "Passer en plein écran");
    btnPE.title = pe ? "Quitter le plein écran" : "Plein écran";
  }
  document.addEventListener("fullscreenchange", majPleinEcran);
  document.addEventListener("webkitfullscreenchange", majPleinEcran);

  /* ---------- Agrandissement (zoom) ---------- */
  var zoom = $("zoom"), vue = $("zoom-vue"), zImg = $("zoom-img");
  var zoomPage = 1, echelle = 1, focusAvantZoom = null;

  function tailleAjustee() {
    var w = vue.clientWidth - 32, h = vue.clientHeight - 32;
    var hp = Math.max(100, Math.min(h, w / RATIO));
    return { w: hp * RATIO, h: hp };
  }
  function appliquerEchelle(fx, fy) {
    var base = tailleAjustee();
    var w = Math.round(base.w * echelle), h = Math.round(base.h * echelle);
    zImg.style.width = w + "px";
    zImg.style.height = h + "px";
    vue.classList.toggle("est-agrandi", echelle > 1);
    $("zoom-moins").disabled = echelle <= 1;
    $("zoom-plus").disabled = echelle >= 4;
    if (fx != null) {
      vue.scrollLeft = fx * w + 16 - vue.clientWidth / 2;
      vue.scrollTop = fy * h + 16 - vue.clientHeight / 2;
    }
  }
  function afficherZoom() {
    zImg.src = fichier(zoomPage);
    zImg.alt = "Page " + zoomPage + " sur " + N + ", agrandie";
    $("zoom-num").textContent = "Page " + zoomPage + " / " + N;
    $("zoom-prec").disabled = zoomPage <= 1;
    $("zoom-suiv").disabled = zoomPage >= N;
    echelle = 1;
    appliquerEchelle();
    vue.scrollTop = 0;
    vue.scrollLeft = 0;
  }
  function ouvrirZoom(n) {
    zoomPage = borne(n, 1, N);
    focusAvantZoom = document.activeElement;
    fermerPanneaux(true);
    zoom.hidden = false;
    afficherZoom();
    $("zoom-fermer").focus();
  }
  function fermerZoom() {
    zoom.hidden = true;
    zImg.removeAttribute("src");
    if (zoomPage !== pageCourante && pagesVisibles(pageCourante, mode).indexOf(zoomPage) === -1) allerA(zoomPage);
    if (focusAvantZoom && focusAvantZoom.focus) focusAvantZoom.focus();
  }
  function changerEchelle(facteur, fx, fy) {
    var avant = echelle;
    echelle = borne(Math.round(echelle * facteur * 100) / 100, 1, 4);
    if (echelle === avant) return;
    if (fx == null) {
      var w = zImg.offsetWidth || 1, h = zImg.offsetHeight || 1;
      fx = (vue.scrollLeft + vue.clientWidth / 2 - 16) / w;
      fy = (vue.scrollTop + vue.clientHeight / 2 - 16) / h;
    }
    appliquerEchelle(borne(fx, 0, 1), borne(fy, 0, 1));
  }
  $("btn-zoom").addEventListener("click", function () { ouvrirZoom(pageCourante); });
  $("zoom-fermer").addEventListener("click", fermerZoom);
  $("zoom-plus").addEventListener("click", function () { changerEchelle(1.5); });
  $("zoom-moins").addEventListener("click", function () { changerEchelle(1 / 1.5); });
  $("zoom-prec").addEventListener("click", function () { if (zoomPage > 1) { zoomPage--; afficherZoom(); } });
  $("zoom-suiv").addEventListener("click", function () { if (zoomPage < N) { zoomPage++; afficherZoom(); } });

  // clic : agrandir au point visé, ou revenir à la page entière ; glisser : déplacer
  var glisse = null;
  vue.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button !== 0) { glisse = { x: e.clientX, y: e.clientY, tactile: true }; return; }
    glisse = { x: e.clientX, y: e.clientY, sl: vue.scrollLeft, st: vue.scrollTop, bouge: false };
    vue.setPointerCapture(e.pointerId);
  });
  vue.addEventListener("pointermove", function (e) {
    if (!glisse || glisse.tactile || echelle <= 1) return;
    var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) glisse.bouge = true;
    vue.scrollLeft = glisse.sl - dx;
    vue.scrollTop = glisse.st - dy;
  });
  vue.addEventListener("pointerup", function (e) {
    if (!glisse) return;
    var g = glisse;
    glisse = null;
    var deplace = g.bouge || Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) > 8;
    if (deplace) return;
    if (echelle > 1) { echelle = 1; appliquerEchelle(); return; }
    var r = zImg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { fermerZoom(); return; }
    echelle = 2.2;
    appliquerEchelle((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  vue.addEventListener("pointercancel", function () { glisse = null; });

  /* ---------- Clic sur une page : agrandissement ---------- */
  var appui = null;
  support.addEventListener("pointerdown", function (e) {
    appui = { x: e.clientX, y: e.clientY, etat: etat };
    mouvement = false;
  }, true);
  support.addEventListener("pointerup", function (e) {
    if (!appui || !livre || (e.pointerType === "mouse" && e.button !== 0)) return;
    var a = appui;
    appui = null;
    if (Math.abs(e.clientX - a.x) > 8 || Math.abs(e.clientY - a.y) > 8 || a.etat !== "read") return;
    var x = e.clientX, y = e.clientY;
    setTimeout(function () {
      if (mouvement || etat !== "read") return;
      var n = pageSousPointeur(x, y);
      if (n) ouvrirZoom(n);
    }, 80);
  }, true);

  function pageSousPointeur(x, y) {
    var bloc = support.querySelector(".stf__block");
    if (!bloc) return null;
    var r = livre.getBoundsRect();
    var b = bloc.getBoundingClientRect();
    var bx = x - b.left - r.left, by = y - b.top - r.top;
    if (by < 0 || by > r.height) return null;
    var vis = visibles();
    if (mode === "simple") return (bx >= r.pageWidth && bx <= 2 * r.pageWidth) ? vis[0] : null;
    if (bx < 0 || bx > r.width) return null;
    var droite = bx >= r.pageWidth;
    if (vis.length === 2) return droite ? vis[1] : vis[0];
    if (vis[0] === 1) return droite ? 1 : null;
    return droite ? null : vis[0];
  }

  /* ---------- Clavier ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!zoom.hidden) {
      if (e.key === "Escape") { e.preventDefault(); fermerZoom(); }
      else if (e.key === "ArrowRight" && echelle <= 1) { e.preventDefault(); $("zoom-suiv").click(); }
      else if (e.key === "ArrowLeft" && echelle <= 1) { e.preventDefault(); $("zoom-prec").click(); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); changerEchelle(1.5); }
      else if (e.key === "-") { e.preventDefault(); changerEchelle(1 / 1.5); }
      else if (e.key === "Tab") { pieger(e, zoom); }
      return;
    }
    if (panneauOuvert) {
      if (e.key === "Escape") { e.preventDefault(); fermerPanneaux(); }
      else if (e.key === "Tab") { pieger(e, $(panneauOuvert)); }
      return;
    }
    if (e.target && e.target.tagName === "INPUT") return;
    switch (e.key) {
      case "ArrowRight": case "PageDown": e.preventDefault(); suivante(); break;
      case "ArrowLeft": case "PageUp": e.preventDefault(); precedente(); break;
      case "Home": e.preventDefault(); allerA(1); break;
      case "End": e.preventDefault(); allerA(N); break;
    }
  });
  function pieger(e, boite) {
    var f = Array.prototype.filter.call(boite.querySelectorAll("button"), function (b) { return !b.disabled && b.offsetParent !== null; });
    if (!f.length) return;
    var premier = f[0], dernier = f[f.length - 1];
    if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  }

  /* ---------- Démarrage ---------- */
  if (!window.St || !window.St.PageFlip) {
    $("chargement").textContent = "Le lecteur n'a pas pu démarrer.";
    return;
  }
  construire(pageCourante);
})();
