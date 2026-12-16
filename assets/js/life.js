/* 云墨 · 生活页交互：说说/影像/时光 tabs、灯箱、相册筛选与时间河流。 */
(function () {
  "use strict";

  const tabs = [...document.querySelectorAll("[data-life-tab]")];
  const panels = [...document.querySelectorAll("[data-life-panel]")];
  const tablist = document.querySelector("[data-life-tabs]");
  const validPanelIds = new Set(panels.map((panel) => panel.dataset.lifePanel));

  function activateTab(id, options = {}) {
    if (!validPanelIds.has(id)) return;

    tabs.forEach((tab) => {
      const active = tab.dataset.lifeTab === id;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });

    panels.forEach((panel) => {
      const active = panel.dataset.lifePanel === id;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });

    if (options.focus) {
      const activeTab = tabs.find((tab) => tab.dataset.lifeTab === id);
      if (activeTab) activeTab.focus();
    }

    if (options.updateHash) {
      try {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${id}`);
      } catch (_) {
        window.location.hash = id;
      }
    }
  }

  if (tablist && tabs.length && panels.length) {
    const initial = window.location.hash.replace("#", "");
    const targetInitial = validPanelIds.has(initial) ? initial : "moments";
    activateTab(targetInitial);
    if (validPanelIds.has(initial)) {
      requestAnimationFrame(() => {
        const target = document.getElementById(targetInitial);
        if (target) target.scrollIntoView({ block: "start" });
      });
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activateTab(tab.dataset.lifeTab, { updateHash: true }));
      tab.addEventListener("keydown", (event) => {
        let targetIndex = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") targetIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") targetIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") targetIndex = 0;
        else if (event.key === "End") targetIndex = tabs.length - 1;
        if (targetIndex === null) return;
        event.preventDefault();
        activateTab(tabs[targetIndex].dataset.lifeTab, { updateHash: true, focus: true });
      });
    });

    window.addEventListener("hashchange", () => {
      const id = window.location.hash.replace("#", "");
      if (validPanelIds.has(id)) activateTab(id);
    });
  }

  /* gallery filter + shared lightbox */

  const galleryItems = [...document.querySelectorAll("[data-gallery-item]")];
  const galleryFilters = [...document.querySelectorAll("[data-filter]")];
  const galleryCount = document.querySelector("[data-gallery-count]");
  const dialog = document.getElementById("lightbox");

  const readGalleryItem = (element) => {
    const image = element.querySelector("img");
    return {
      src: element.getAttribute("href"),
      alt: image ? image.alt : "",
      title: element.dataset.title || "",
      note: element.dataset.note || "",
    };
  };

  const setGalleryFilter = (filter) => {
    galleryFilters.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    let visible = 0;
    galleryItems.forEach((item) => {
      const match = filter === "all" || item.dataset.category === filter;
      item.hidden = !match;
      if (match) visible += 1;
    });

    if (galleryCount) {
      galleryCount.textContent = `${visible} frame${visible === 1 ? "" : "s"}`;
    }
  };

  galleryFilters.forEach((button) => {
    button.addEventListener("click", () => setGalleryFilter(button.dataset.filter));
  });
  setGalleryFilter("all");

  if (dialog && typeof dialog.showModal === "function") {
    const image = document.getElementById("lightboxImage");
    const title = document.getElementById("lightboxTitle");
    const note = document.getElementById("lightboxNote");
    const indexLabel = document.getElementById("lightboxIndex");
    const closeButton = dialog.querySelector("[data-lightbox-close]");
    const prevButton = dialog.querySelector("[data-lightbox-prev]");
    const nextButton = dialog.querySelector("[data-lightbox-next]");

    let currentItems = [];
    let currentIndex = 0;

    const renderLightbox = () => {
      const item = currentItems[currentIndex];
      if (!item) return;
      image.src = item.src;
      image.alt = item.alt || item.title || "";
      title.textContent = item.title || "";
      note.textContent = item.note || "";
      indexLabel.textContent = `${String(currentIndex + 1).padStart(2, "0")} / ${String(currentItems.length).padStart(2, "0")}`;
      dialog.classList.toggle("is-single", currentItems.length <= 1);
    };

    const stepLightbox = (direction) => {
      if (currentItems.length <= 1) return;
      currentIndex = (currentIndex + direction + currentItems.length) % currentItems.length;
      renderLightbox();
    };

    const openLightbox = (items, startIndex = 0) => {
      if (!items.length) return;
      currentItems = items;
      currentIndex = Math.max(0, Math.min(startIndex, items.length - 1));
      renderLightbox();
      document.documentElement.classList.add("lightbox-open");
      if (!dialog.open) dialog.showModal();
    };

    const closeLightbox = () => {
      if (dialog.open) dialog.close();
    };

    closeButton.addEventListener("click", closeLightbox);
    prevButton.addEventListener("click", () => stepLightbox(-1));
    nextButton.addEventListener("click", () => stepLightbox(1));
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeLightbox();
    });
    dialog.addEventListener("close", () => {
      document.documentElement.classList.remove("lightbox-open");
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    galleryItems.forEach((item) => {
      item.addEventListener("click", (event) => {
        event.preventDefault();
        const visible = galleryItems.filter((candidate) => !candidate.hidden);
        const start = Math.max(0, visible.indexOf(item));
        openLightbox(visible.map(readGalleryItem), start);
      });
    });

    document.querySelectorAll("[data-album]").forEach((button) => {
      button.addEventListener("click", () => {
        const items = galleryItems
          .filter((item) => item.dataset.category === button.dataset.album)
          .map(readGalleryItem);
        openLightbox(items, 0);
      });
    });

    document.querySelectorAll("[data-lightbox-image]").forEach((button) => {
      button.addEventListener("click", () => {
        openLightbox([
          {
            src: button.dataset.src,
            alt: button.querySelector("img")?.alt || "",
            title: button.dataset.title || "",
            note: button.dataset.note || "",
          },
        ]);
      });
    });
  }

  /* time river */

  const river = document.querySelector("[data-river]");
  const riverStage = document.querySelector("[data-river-stage]");

  if (river && riverStage) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prevButton = document.querySelector("[data-river-prev]");
    const nextButton = document.querySelector("[data-river-next]");

    const syncRiverButtons = () => {
      if (prevButton) prevButton.disabled = river.scrollLeft <= 3;
      if (nextButton) nextButton.disabled = river.scrollLeft >= river.scrollWidth - river.clientWidth - 3;
    };

    const revealRiver = () => {
      riverStage.classList.add("is-drawn");
      syncRiverButtons();
    };

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            revealRiver();
            observer.disconnect();
          });
        },
        { threshold: 0.2 }
      );
      observer.observe(riverStage);
    } else {
      revealRiver();
    }

    const scrollRiver = (direction) => {
      const amount = Math.max(280, Math.min(460, river.clientWidth * 0.58));
      river.scrollTo({
        left: river.scrollLeft + direction * amount,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    };

    if (prevButton) prevButton.addEventListener("click", () => scrollRiver(-1));
    if (nextButton) nextButton.addEventListener("click", () => scrollRiver(1));
    river.addEventListener("scroll", syncRiverButtons, { passive: true });
    window.addEventListener("resize", syncRiverButtons);

    let dragging = false;
    let dragStartX = 0;
    let dragStartLeft = 0;
    let dragPointer = null;

    river.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      dragging = true;
      dragStartX = event.clientX;
      dragStartLeft = river.scrollLeft;
      dragPointer = event.pointerId;
      river.classList.add("is-dragging");
      try {
        river.setPointerCapture(event.pointerId);
      } catch (_) {
        /* Pointer capture is best-effort. */
      }
    });

    river.addEventListener("pointermove", (event) => {
      if (!dragging || event.pointerId !== dragPointer) return;
      const delta = event.clientX - dragStartX;
      if (Math.abs(delta) < 4) return;
      event.preventDefault();
      river.scrollLeft = dragStartLeft - delta;
    });

    const endDrag = (event) => {
      if (!dragging) return;
      if (event && dragPointer !== null && event.pointerId !== dragPointer) return;
      dragging = false;
      dragPointer = null;
      river.classList.remove("is-dragging");
    };

    river.addEventListener("pointerup", endDrag);
    river.addEventListener("pointercancel", endDrag);
    river.addEventListener("lostpointercapture", endDrag);
    river.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollRiver(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollRiver(1);
      }
    });

    syncRiverButtons();
  }
})();
