(function () {
  "use strict";

  var app = document.getElementById("app");
  var regionTemplate = document.getElementById("tpl-region");
  var profileTemplate = document.getElementById("tpl-profile");

  var LANGUAGES = {
    br: {
      lang: "pt-BR",
      pageTitle: "Bianca Rossi 🦋 | Ficou Curioso?",
      title: "Ficou Curioso?",
      subtitle:
        "sim, eu tenho... vem ver meus conteúd0s que nao posto em nenhum outro lugar",
      online: "online agora",
      button: "MEU TELEGRAM",
      secure: "site seguro e anônimo",
      redirect: "abrindo seu link...",
      verified: "Conta verificada",
      dark: "Ativar modo escuro",
      light: "Ativar modo claro",
      photoAlt: "Foto de Bianca Rossi 🦋",
      enlarge: "Ampliar foto de Bianca Rossi 🦋",
      lightbox: "Foto de perfil ampliada",
      destination: "https://abrir.link/BnESz",
    },
    es: {
      lang: "es",
      pageTitle: "Bianca Rossi 🦋 | ¿Te da curiosidad?",
      title: "¿Te da curiosidad?",
      subtitle:
        "Sí, tengo... ven a ver el contenido que no publico en ningún otro lugar",
      online: "en línea ahora",
      button: "MI TELEGRAM",
      secure: "sitio seguro y anónimo",
      redirect: "abriendo tu enlace...",
      verified: "Cuenta verificada",
      dark: "Activar modo oscuro",
      light: "Activar modo claro",
      photoAlt: "Foto de Bianca Rossi 🦋",
      enlarge: "Ampliar foto de Bianca Rossi 🦋",
      lightbox: "Foto de perfil ampliada",
      destination: "https://t.me/biancarossi1_bot",
    },
    en: {
      lang: "en",
      pageTitle: "Bianca Rossi 🦋 | Feeling curious?",
      title: "Feeling curious?",
      subtitle: "Yes, I do... come see the content I don't post anywhere else",
      online: "online now",
      button: "MY TELEGRAM",
      secure: "safe and anonymous site",
      redirect: "opening your link...",
      verified: "Verified account",
      dark: "Enable dark mode",
      light: "Enable light mode",
      photoAlt: "Photo of Bianca Rossi 🦋",
      enlarge: "Enlarge photo of Bianca Rossi 🦋",
      lightbox: "Enlarged profile photo",
      destination: "https://t.me/biancarossi1_bot",
    },
  };

  var LIGHT_STYLE =
    "--privacy-grad-start:#2aabee;--privacy-grad-end:#229ed9;--bg-grad-start:#eaf6fd;--card-bg:#ffffff;--privacy-text:#343434";

  function applyTheme(root, theme) {
    root.classList.toggle("dark-mode", theme === "dark");
    if (theme === "dark") root.removeAttribute("style");
    else root.setAttribute("style", LIGHT_STYLE);
  }

  function savedTheme() {
    try {
      return localStorage.getItem("privame-theme-biancay") === "dark" ? "dark" : "light";
    } catch (error) {
      return "light";
    }
  }

  function storeTheme(value) {
    try {
      localStorage.setItem("privame-theme-biancay", value);
    } catch (error) {
      /* modo privado / storage bloqueado */
    }
  }

  function setText(selector, value) {
    var element = app.querySelector(selector);
    if (element) element.textContent = value;
  }

  function renderRegionChoice() {
    document.documentElement.lang = "pt-BR";
    document.documentElement.dir = "ltr";
    document.title = "Bianca — escolha seu idioma";

    app.innerHTML = "";
    app.appendChild(regionTemplate.content.cloneNode(true));

    app.querySelectorAll("[data-region]").forEach(function (button) {
      button.addEventListener("click", function () {
        renderProfile(button.dataset.region);
      });
    });
  }

  function renderProfile(region) {
    var copy = LANGUAGES[region] || LANGUAGES.br;

    document.documentElement.lang = copy.lang;
    document.documentElement.dir = "ltr";
    document.title = copy.pageTitle;

    app.innerHTML = "";
    app.appendChild(profileTemplate.content.cloneNode(true));

    var root = app.querySelector(".legacy-profile-page");
    var theme = savedTheme();
    applyTheme(root, theme);

    setText(".title", copy.title);
    setText(".subtitle", copy.subtitle);
    setText("#onlineText", copy.online);
    setText("#buttonText", copy.button);
    setText("#secureText", copy.secure);
    setText("#redirectText", copy.redirect);

    var verified = app.querySelector("#verifiedIcon");
    if (verified) verified.setAttribute("aria-label", copy.verified);

    app.querySelectorAll("#avatarImg, #lightboxImg").forEach(function (image) {
      image.setAttribute(image.tagName === "IMG" ? "alt" : "aria-label", copy.photoAlt);
    });
    var avatarRing = app.querySelector("#avatarRing");
    if (avatarRing) avatarRing.setAttribute("aria-label", copy.enlarge);
    var lightbox = app.querySelector("#avatarLightbox");
    if (lightbox) lightbox.setAttribute("aria-label", copy.lightbox);

    bindThemeToggle(copy);
    bindVerifiedPulse();
    animateStoryRing();
    bindLightbox();
    bindRedirect(copy);
  }

  function bindThemeToggle(copy) {
    var root = app.querySelector(".legacy-profile-page");
    var button = app.querySelector("#themeToggle");
    if (!root || !button) return;

    var syncLabel = function () {
      button.setAttribute(
        "aria-label",
        root.classList.contains("dark-mode") ? copy.light : copy.dark
      );
    };

    syncLabel();

    button.addEventListener("click", function () {
      var next = root.classList.contains("dark-mode") ? "light" : "dark";
      storeTheme(next);
      applyTheme(root, next);
      syncLabel();
    });
  }

  function bindVerifiedPulse() {
    var verified = app.querySelector("#verifiedIcon");
    if (!verified) return;

    setTimeout(function () {
      verified.classList.add("pulse");
      verified.addEventListener(
        "animationend",
        function removePulse() {
          verified.classList.remove("pulse");
          verified.removeEventListener("animationend", removePulse);
        },
        { once: true }
      );
    }, 3000);
  }

  function animateStoryRing() {
    var arc = app.querySelector("#ringArc");
    var solid = app.querySelector("#ringSolid");
    var reveal = app.querySelector("#ringReveal");
    if (!arc || !solid || !reveal) return;

    var circumference = 402.1;
    var stopped = false;

    var setReveal = function (value) {
      reveal.style.strokeDashoffset = value;
    };
    var setOpacity = function (element, value) {
      element.style.opacity = value;
    };
    var easeInOut = function (value) {
      return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
    };
    var easeOutQuart = function (value) {
      return 1 - Math.pow(1 - value, 4);
    };

    var startCycle = function () {
      setOpacity(arc, 1);
      setOpacity(solid, 0);
      setReveal(circumference);
      arc.style.strokeDasharray = "6 5";

      var start = null;
      var draw = function (time) {
        if (stopped) return;
        if (start === null) start = time;
        var progress = Math.min((time - start) / 430, 1);
        setReveal(circumference * (1 - easeInOut(progress)));
        if (progress < 1) {
          requestAnimationFrame(draw);
          return;
        }

        setReveal(0);
        var closeStart = null;
        var closeRing = function (now) {
          if (stopped) return;
          if (closeStart === null) closeStart = now;
          var progressClose = Math.min((now - closeStart) / 340, 1);
          var eased = easeOutQuart(progressClose);
          setOpacity(arc, 1 - eased);
          setOpacity(solid, eased);
          arc.style.strokeDasharray = "6 " + (5 * (1 - eased)).toFixed(2);
          if (progressClose < 1) {
            requestAnimationFrame(closeRing);
            return;
          }
          setOpacity(arc, 0);
          setOpacity(solid, 1);
          stopped = true;
          solid.classList.add("ring-blink");
          solid.addEventListener(
            "animationend",
            function () {
              solid.classList.remove("ring-blink");
            },
            { once: true }
          );
        };
        requestAnimationFrame(closeRing);
      };
      requestAnimationFrame(draw);
    };

    setReveal(circumference);
    setOpacity(arc, 1);
    setOpacity(solid, 0);
    setTimeout(startCycle, 300);

    window.addEventListener("pageshow", function (event) {
      if (event.persisted && !stopped) {
        stopped = true;
        setReveal(0);
        setOpacity(arc, 0);
        setOpacity(solid, 1);
      }
    });
  }

  function bindLightbox() {
    var ring = app.querySelector("#avatarRing");
    var lightbox = app.querySelector("#avatarLightbox");
    if (!ring || !lightbox) return;

    var autoClose;
    var holdTimer;

    var closeLightbox = function () {
      lightbox.classList.remove("open");
      clearTimeout(autoClose);
    };
    var openLightbox = function () {
      lightbox.classList.add("open");
      clearTimeout(autoClose);
      autoClose = setTimeout(closeLightbox, 2000);
    };

    ring.addEventListener("click", openLightbox);
    ring.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });
    ring.addEventListener(
      "touchstart",
      function () {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(openLightbox, 280);
      },
      { passive: true }
    );
    ring.addEventListener("touchend", function () {
      clearTimeout(holdTimer);
    });
    ring.addEventListener("touchcancel", function () {
      clearTimeout(holdTimer);
    });
    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) closeLightbox();
    });
  }

  function bindRedirect(copy) {
    var button = app.querySelector("#telegramBtn");
    var screen = app.querySelector("#redirectScreen");
    var fill = app.querySelector("#redirectProgressFill");
    var card = app.querySelector(".card");
    if (!button || !screen || !fill || !card) return;

    button.setAttribute("href", copy.destination);

    var redirecting = false;

    var reset = function () {
      redirecting = false;
      fill.style.width = "0%";
      screen.classList.remove("open");
      card.classList.remove("card-hidden");
    };

    button.addEventListener("click", function (event) {
      event.preventDefault();
      if (redirecting) return;
      redirecting = true;

      card.classList.add("card-hidden");
      screen.classList.add("open");
      fill.style.width = "0%";

      var start = null;
      var progress = function (time) {
        if (start === null) start = time;
        var percent = Math.min((time - start) / 1000, 1);
        fill.style.width = percent * 100 + "%";
        if (percent < 1) requestAnimationFrame(progress);
        else window.location.href = copy.destination;
      };
      requestAnimationFrame(progress);
    });

    window.addEventListener("pageshow", reset);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") reset();
    });
  }

  renderRegionChoice();
})();
