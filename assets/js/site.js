/* Shared interactions for 云墨 · Personal Site. No dependencies. */

const root = document.documentElement;
const themeKey = "yunmo-theme-v2";

function currentTheme() {
  return root.dataset.theme === "dark" ? "dark" : "light";
}

function updateThemeChrome(theme) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0d1512" : "#f3eee3");
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-label", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
    button.setAttribute("title", theme === "dark" ? "切换到浅色模式" : "切换到深色模式");
  });
}

updateThemeChrome(currentTheme());

document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem(themeKey, next);
    } catch (_) {
      /* Private mode or storage disabled: keep the in-page preference. */
    }
    updateThemeChrome(next);
  });
});

/* header */

const header = document.querySelector("[data-header]");
if (header && header.classList.contains("site-header--over")) {
  const syncHeader = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 26);
  };
  syncHeader();
  window.addEventListener("scroll", syncHeader, { passive: true });
}

/* mobile menu */

document.querySelectorAll(".mobile-nav").forEach((details) => {
  const close = () => details.removeAttribute("open");
  document.addEventListener("click", (event) => {
    if (details.open && !details.contains(event.target)) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  details.querySelectorAll("a").forEach((link) => link.addEventListener("click", close));
});

/* scroll reveals */

const revealItems = [...document.querySelectorAll("[data-reveal]")];
if ("IntersectionObserver" in window && revealItems.length > 0) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
  );

  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-visible"));
}

/* hero star field */

const starCanvas = document.querySelector("[data-stars]");
if (starCanvas && starCanvas.getContext) {
  const context = starCanvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let stars = [];
  let shootingStar = null;
  let frame = 0;
  let previous = 0;
  let nextShootingStar = 0;

  const random = (min, max) => min + Math.random() * (max - min);

  function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = starCanvas.clientWidth;
    height = starCanvas.clientHeight;
    starCanvas.width = Math.max(1, Math.round(width * ratio));
    starCanvas.height = Math.max(1, Math.round(height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = Math.max(60, Math.min(220, Math.round((width * height) / 9000)));
    stars = Array.from({ length: count }, (_, index) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() < 0.88 ? random(0.5, 1.3) : random(1.4, 2.1),
      alpha: random(0.2, 0.75),
      phase: random(0, Math.PI * 2),
      speed: random(0.003, 0.012),
      drift: random(-0.035, 0.035),
      warm: index % 11 === 0,
    }));
    nextShootingStar = performance.now() + random(5000, 12000);
  }

  function drawStar(star, time) {
    const twinkle = 0.58 + 0.42 * Math.sin(time * star.speed + star.phase);
    context.beginPath();
    context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    context.fillStyle = star.warm
      ? `rgba(236, 184, 116, ${star.alpha * twinkle})`
      : `rgba(217, 236, 226, ${star.alpha * twinkle})`;
    context.fill();
  }

  function drawShootingStar(time) {
    if (!shootingStar && time > nextShootingStar) {
      shootingStar = {
        x: random(width * 0.35, width * 1.05),
        y: random(30, height * 0.35),
        vx: random(-0.9, -0.55),
        vy: random(0.24, 0.4),
        life: 0,
        maxLife: random(36, 58),
      };
    }

    if (!shootingStar) return;

    shootingStar.life += 1;
    shootingStar.x += shootingStar.vx * 9;
    shootingStar.y += shootingStar.vy * 9;
    const progress = shootingStar.life / shootingStar.maxLife;
    const opacity = Math.sin(Math.min(1, progress) * Math.PI) * 0.72;

    const gradient = context.createLinearGradient(
      shootingStar.x,
      shootingStar.y,
      shootingStar.x - shootingStar.vx * 90,
      shootingStar.y - shootingStar.vy * 90
    );
    gradient.addColorStop(0, `rgba(255, 244, 214, ${opacity})`);
    gradient.addColorStop(1, "rgba(255, 244, 214, 0)");
    context.strokeStyle = gradient;
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(shootingStar.x, shootingStar.y);
    context.lineTo(shootingStar.x - shootingStar.vx * 90, shootingStar.y - shootingStar.vy * 90);
    context.stroke();

    if (progress >= 1) {
      shootingStar = null;
      nextShootingStar = performance.now() + random(9000, 18000);
    }
  }

  function render(time) {
    if (document.hidden) {
      frame = requestAnimationFrame(render);
      return;
    }

    if (time - previous > 32) {
      previous = time;
      context.clearRect(0, 0, width, height);

      for (const star of stars) {
        if (!reduceMotion) {
          star.y -= star.speed * 9;
          star.x += star.drift;
          if (star.y < -4) {
            star.y = height + 4;
            star.x = Math.random() * width;
          }
          if (star.x < -4) star.x = width + 4;
          if (star.x > width + 4) star.x = -4;
        }
        drawStar(star, time);
      }

      if (!reduceMotion) drawShootingStar(time);
    }

    frame = requestAnimationFrame(render);
  }

  resizeCanvas();
  frame = requestAnimationFrame(render);

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resizeCanvas, 160);
  });

  window.addEventListener("pagehide", () => cancelAnimationFrame(frame), { once: true });
}
