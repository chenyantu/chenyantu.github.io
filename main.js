/* ==========================================================================
   Chloe Chan — Personal Site
   Behaviour: header state, scroll reveal, active nav, footer year
   ========================================================================== */

(function () {
  "use strict";

  var reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  /* ---------- Header: hairline + shadow once the page moves ---------- */
  var header = document.querySelector(".site-header");

  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Scroll reveal ---------- */
  var revealables = Array.prototype.slice.call(
    document.querySelectorAll(".reveal")
  );

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealables.forEach(function (el) {
      el.classList.add("is-in");
    });
  } else {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.06 }
    );

    revealables.forEach(function (el) {
      var group = el.parentElement;
      var idx = group
        ? Array.prototype.indexOf.call(group.children, el)
        : 0;
      el.style.setProperty("--d", Math.min(idx, 5) * 70 + "ms");
      revealObserver.observe(el);
    });

    /* Fallback: if the observer has not fired for anything currently on
       screen after 2.2s, reveal those elements directly. Keeps the page
       from ever rendering blank; off-screen items keep their animation. */
    window.setTimeout(function () {
      revealables.forEach(function (el) {
        if (el.classList.contains("is-in")) return;
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) {
          el.classList.add("is-in");
        }
      });
    }, 2200);
  }

  /* ---------- Active nav link ---------- */
  var navLinks = Array.prototype.slice.call(
    document.querySelectorAll(".nav a[href^='#']")
  );

  var targets = navLinks
    .map(function (link) {
      return {
        link: link,
        el: document.getElementById(link.getAttribute("href").slice(1))
      };
    })
    .filter(function (t) {
      return t.el;
    });

  if (targets.length && "IntersectionObserver" in window) {
    var visible = new Set();

    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            visible.add(entry.target);
          } else {
            visible.delete(entry.target);
          }
        });

        // topmost visible section wins
        var current = null;
        targets.forEach(function (t) {
          if (!visible.has(t.el)) return;
          if (!current || t.el.offsetTop < current.el.offsetTop) {
            current = t;
          }
        });

        navLinks.forEach(function (link) {
          link.classList.remove("is-active");
          link.removeAttribute("aria-current");
        });

        if (current) {
          current.link.classList.add("is-active");
          current.link.setAttribute("aria-current", "true");
        }
      },
      { rootMargin: "-76px 0px -55% 0px", threshold: 0 }
    );

    targets.forEach(function (t) {
      sectionObserver.observe(t.el);
    });
  }

  /* ---------- Footer year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
})();

