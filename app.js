(() => {
  const STORAGE_KEY = "looksLikePeace.visit.v1";
  const SELECTED_KEY = "looksLikePeace.selectedPainting.v1";
  const paintings = window.LOOKS_LIKE_PEACE?.paintings || [];
  if (!paintings.length) return;

  const emptyVisit = () => ({ stage: 1, firstLabel: "", revisedLabel: "", skippedFirst: false, completed: false });
  const storageKeyFor = (paintingId) => `${STORAGE_KEY}.${paintingId}`;
  const loadSelectedId = () => {
    try { return sessionStorage.getItem(SELECTED_KEY); } catch { return null; }
  };
  const loadVisit = (paintingId) => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKeyFor(paintingId)) || "null");
      return saved && typeof saved === "object" ? { ...emptyVisit(), ...saved } : emptyVisit();
    } catch {
      return emptyVisit();
    }
  };
  let artwork = null;
  let selectedPaintingId = paintings.some((item) => item.id === loadSelectedId())
    ? loadSelectedId()
    : paintings[0].id;
  let visit = emptyVisit();
  let comparison = null;
  let comparisonInitializing = false;
  let comparisonFrameObserver = null;
  let comparisonResizeHandler = null;

  const saveVisit = () => {
    if (!artwork) return;
    try {
      sessionStorage.setItem(storageKeyFor(artwork.id), JSON.stringify(visit));
    } catch {
      const status = document.querySelector("[data-save-status]");
      if (status) status.textContent = "This browser could not save the response for this session.";
    }
  };
  const text = (selector, value) => document.querySelectorAll(selector).forEach((el) => { el.textContent = value; });

  function fillArtwork() {
    document.querySelectorAll("[data-artwork-image]").forEach((img) => {
      img.hidden = !artwork.image;
      if (artwork.image) img.src = artwork.image;
      else img.removeAttribute("src");
      img.alt = artwork.imageAlt;
    });
    document.querySelectorAll("[data-artwork-fallback]").forEach((fallback) => {
      fallback.hidden = Boolean(artwork.image);
      fallback.replaceChildren();
      if (!artwork.image) {
        const title = document.createElement("strong");
        title.textContent = artwork.title;
        const message = document.createElement("p");
        message.textContent = artwork.imageUnavailableMessage || "The original artwork image is not available in the materials for this visit. Compare it in the historical context stage.";
        const link = document.createElement("a");
        link.href = artwork.museumUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "View the collection record";
        fallback.append(title, message, link);
      }
    });
    text("[data-artwork-title]", artwork.title);
    text("[data-artwork-artist]", artwork.artist);
    text("[data-artwork-date]", artwork.date);
    text("[data-artwork-credit]", `${artwork.museum} · ${artwork.credit}`);
    window.LOOKS_LIKE_PEACE_ACTIVE_WORLD = artwork.splatFile;
    window.dispatchEvent(new CustomEvent("looks-like-peace:world", { detail: { url: artwork.splatFile } }));
    document.querySelectorAll("[data-met-link]").forEach((link) => { link.href = artwork.museumUrl; });
    document.querySelectorAll("[data-study-link]").forEach((link) => {
      const available = Boolean(artwork.studyUrl);
      link.href = artwork.studyUrl || "#";
      link.hidden = !available;
      link.previousElementSibling?.toggleAttribute("hidden", !available);
    });
    document.querySelectorAll("[data-native-perspectives-link]").forEach((link) => { link.href = artwork.nativePerspectivesUrl; });
    document.querySelectorAll("[data-native-perspectives-link]").forEach((link) => {
      const available = Boolean(artwork.nativePerspectivesUrl);
      link.hidden = !available;
      link.previousElementSibling?.toggleAttribute("hidden", !available);
    });
    document.querySelectorAll("[data-political-context-link]").forEach((link) => {
      const available = Boolean(artwork.politicalContextUrl);
      link.href = artwork.politicalContextUrl || "#";
      link.hidden = !available;
      link.previousElementSibling?.toggleAttribute("hidden", !available);
    });
    document.querySelectorAll("[data-juxtapose-source-link]").forEach((link) => {
      const available = Boolean(artwork.juxtaposeSourceUrl);
      link.href = artwork.juxtaposeSourceUrl || "#";
      link.hidden = !available;
      link.previousElementSibling?.toggleAttribute("hidden", !available);
    });
    document.querySelectorAll("[data-welcome-image]").forEach((img) => { img.src = artwork.image || artwork.thumbnail || ""; });
    renderWalkthrough();
    renderAnnotations();
  }

  function renderPaintingOptions() {
    const options = document.querySelector("[data-painting-options]");
    options.replaceChildren();
    paintings.forEach((painting) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "painting-option";
      button.dataset.paintingId = painting.id;
      button.setAttribute("aria-pressed", String(painting.id === selectedPaintingId));
      const image = document.createElement("img");
      image.src = painting.thumbnail || painting.image;
      image.alt = "";
      image.loading = "lazy";
      const copy = document.createElement("span");
      copy.className = "painting-option-copy";
      const title = document.createElement("strong");
      title.textContent = painting.title;
      const details = document.createElement("span");
      details.textContent = `${painting.artist} · ${painting.date}`;
      const credit = document.createElement("span");
      credit.textContent = painting.museum;
      copy.append(title, details, credit);
      const mark = document.createElement("span");
      mark.className = "selection-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "✓";
      button.append(image, copy, mark);
      button.addEventListener("click", () => {
        selectedPaintingId = painting.id;
        document.querySelectorAll(".painting-option").forEach((option) => {
          option.setAttribute("aria-pressed", String(option.dataset.paintingId === selectedPaintingId));
        });
        document.querySelector("[data-begin-painting]").disabled = false;
      });
      options.append(button);
    });
    document.querySelector("[data-begin-painting]").disabled = !paintings.some((item) => item.id === selectedPaintingId);
  }

  function showWelcome() {
    document.querySelector("[data-screen='welcome']").hidden = false;
    document.querySelector("[data-screen='introduction']").hidden = true;
    document.querySelector("[data-screen='selection']").hidden = true;
    document.querySelector("#experience").hidden = true;
    document.querySelector(".site-header").hidden = true;
    document.querySelector(".site-footer").hidden = true;
    document.querySelector("#welcome-heading").focus({ preventScroll: true });
  }

  function showSelection() {
    renderPaintingOptions();
    document.querySelector("[data-screen='welcome']").hidden = true;
    document.querySelector("[data-screen='introduction']").hidden = true;
    document.querySelector("[data-screen='selection']").hidden = false;
    document.querySelector("#experience").hidden = true;
    document.querySelector(".site-header").hidden = true;
    document.querySelector(".site-footer").hidden = true;
    document.querySelector("#selection-heading").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function showIntroduction() {
    document.querySelector("[data-screen='welcome']").hidden = true;
    document.querySelector("[data-screen='introduction']").hidden = false;
    document.querySelector("[data-screen='selection']").hidden = true;
    document.querySelector("#experience").hidden = true;
    document.querySelector(".site-header").hidden = true;
    document.querySelector(".site-footer").hidden = true;
    document.querySelector("#introduction-heading").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function beginPainting() {
    const nextArtwork = paintings.find((item) => item.id === selectedPaintingId);
    if (!nextArtwork) return;
    if (artwork && artwork.id !== nextArtwork.id) {
      comparisonFrameObserver?.disconnect();
      comparisonFrameObserver = null;
      if (comparisonResizeHandler) window.removeEventListener("resize", comparisonResizeHandler);
      comparisonResizeHandler = null;
      comparison = null;
      comparisonInitializing = false;
      const mount = document.querySelector("#juxtapose-mount");
      mount.className = "juxtapose-mount";
      mount.removeAttribute("aria-describedby");
      mount.replaceChildren();
      document.querySelector("#comparison-fallback").hidden = true;
      document.querySelectorAll("[data-compare]").forEach((button) => { button.disabled = false; });
    }
    artwork = nextArtwork;
    try { sessionStorage.setItem(SELECTED_KEY, artwork.id); } catch { /* Continue without persisting the selection. */ }
    visit = loadVisit(artwork.id);
    fillArtwork();
    document.querySelector("#first-label").value = visit.firstLabel;
    updateReconsider();
    document.querySelector("[data-screen='welcome']").hidden = true;
    document.querySelector("[data-screen='introduction']").hidden = true;
    document.querySelector("[data-screen='selection']").hidden = true;
    document.querySelector("#experience").hidden = false;
    document.querySelector(".site-header").hidden = false;
    document.querySelector(".site-footer").hidden = false;
    goToStage(visit.stage, false);
  }

  function renderWalkthrough() {
    const container = document.querySelector("[data-walkthrough]");
    if (!container) return;
    container.replaceChildren();
    if (artwork.walkthroughVideo) {
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "none";
      video.src = artwork.walkthroughVideo;
      video.setAttribute("aria-label", `Optional walkthrough for ${artwork.title}`);
      container.append(video);
    }
  }

  function renderAnnotations() {
    const list = document.querySelector("[data-annotation-list]");
    if (!list) return;
    list.replaceChildren();
    artwork.annotations.forEach((item) => {
      const article = document.createElement("details");
      article.className = "annotation-item";
      const heading = document.createElement("summary");
      heading.textContent = item.heading;
      const label = document.createElement("p");
      label.className = "evidence-label";
      label.textContent = item.tag;
      const statement = document.createElement("p");
      statement.textContent = item.statement;
      const reflection = document.createElement("p");
      reflection.className = "reflection-prompt";
      reflection.textContent = `Question to consider: ${item.reflection}`;
      const source = document.createElement("p");
      source.className = "evidence-label source-label";
      source.textContent = `Source: ${item.source}`;
      const content = document.createElement("div");
      content.className = "annotation-item-content";
      content.append(label, statement, reflection, source);
      article.append(heading, content);
      list.append(article);
    });
  }

  function updateReconsider() {
    text("[data-first-label-display]", visit.firstLabel.trim() || (visit.skippedFirst ? "No first label saved — you chose to skip." : "No first label saved."));
    text("[data-revised-label-display]", visit.revisedLabel.trim() || "Not written yet.");
    document.querySelector("[data-skipped-prompt]").hidden = !visit.skippedFirst;
    document.querySelector("#revised-label").value = visit.revisedLabel;
    document.querySelector("[data-completion]").hidden = !visit.completed;
    document.querySelector("[data-save-status]").textContent = visit.completed
      ? (visit.revisedLabel.trim() ? "Your response is saved for this browser session." : "You finished without writing a revised label.")
      : "";
  }

  function goToStage(stage, focusHeading = true) {
    const target = Math.min(4, Math.max(1, Number(stage) || 1));
    visit.stage = target;
    window.LOOKS_LIKE_PEACE_ACTIVE_STAGE = target;
    window.dispatchEvent(new CustomEvent("looks-like-peace:stage", { detail: { stage: target } }));
    saveVisit();
    document.querySelectorAll("[data-stage-panel]").forEach((panel) => {
      const active = Number(panel.dataset.stagePanel) === target;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
    document.querySelectorAll("[data-stage]").forEach((button) => {
      if (Number(button.dataset.stage) === target) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    updateReconsider();
    if (target === 3) {
      if (artwork?.juxtaposeEmbed) initComparison();
      else requestAnimationFrame(initComparison);
    }
    if (focusHeading) document.querySelector(`#stage-${target} h1`)?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
    ctx.stroke();
  }

  function wrapCanvasText(ctx, value, maxWidth) {
    const words = value.split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function makeAnnotationImage() {
    return new Promise((resolve, reject) => {
      const base = new Image();
      base.crossOrigin = "anonymous";
      base.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = base.naturalWidth;
        canvas.height = base.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas is unavailable"));
        ctx.drawImage(base, 0, 0, canvas.width, canvas.height);

        const width = canvas.width;
        const margin = 34;
        const gap = 18;
        const cardWidth = (width - margin * 2 - gap) / 2;
        const cards = [
          { item: artwork.annotations[0], x: margin, y: 34, targetX: 92, targetY: 724 },
          { item: artwork.annotations[1], x: margin + cardWidth + gap, y: 34, targetX: 1040, targetY: 510 },
          { item: artwork.annotations[2], x: margin, y: 246, targetX: 735, targetY: 716 },
          { item: artwork.annotations[3], x: margin + cardWidth + gap, y: 246, targetX: 870, targetY: 570 }
        ];
        cards.forEach(({ item, x, y, targetX, targetY }) => {
          const boxHeight = 188;
          const centerX = x + cardWidth * 0.5;
          const lineStartY = y + boxHeight;
          ctx.strokeStyle = "#741d2d";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(centerX, lineStartY);
          ctx.lineTo(targetX, targetY);
          ctx.stroke();
          ctx.fillStyle = "#741d2d";
          ctx.beginPath();
          ctx.arc(targetX, targetY, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#fffaf1";
          ctx.stroke();

          ctx.fillStyle = "rgba(255, 249, 238, 0.97)";
          ctx.strokeStyle = "#9b5b43";
          ctx.lineWidth = 2;
          roundedRect(ctx, x, y, cardWidth, boxHeight, 12);
          ctx.fillStyle = "#741d2d";
          ctx.font = "700 15px Arial, sans-serif";
          ctx.fillText(item.tag.toUpperCase(), x + 17, y + 25);
          ctx.fillStyle = "#4a101b";
          ctx.font = "bold 23px Georgia, serif";
          ctx.fillText(item.heading, x + 17, y + 54);
          ctx.fillStyle = "#292521";
          ctx.font = "17px Arial, sans-serif";
          const lines = wrapCanvasText(ctx, item.overlayText, cardWidth - 34);
          lines.slice(0, 4).forEach((line, index) => ctx.fillText(line, x + 17, y + 82 + index * 23));
        });
        resolve(canvas.toDataURL("image/png"));
      };
      base.onerror = () => reject(new Error("The original artwork image could not be loaded"));
      base.src = artwork.image;
    });
  }

  async function initComparison() {
    const mount = document.querySelector("#juxtapose-mount");
    const fallback = document.querySelector("#comparison-fallback");
    if (artwork.juxtaposeEmbed) {
      const currentFrame = mount.querySelector("iframe");
      if (currentFrame?.src === artwork.juxtaposeEmbed) return;
      const frame = document.createElement("iframe");
      frame.className = "juxtapose-embed-frame";
      frame.src = artwork.juxtaposeEmbed;
      frame.title = `${artwork.title} original and annotated comparison`;
      frame.loading = "lazy";
      frame.allow = "fullscreen";
      const baseHeight = artwork.juxtaposeHeight || 947;
      const resizeFrame = () => {
        const width = mount.clientWidth;
        const fittedHeight = artwork.juxtaposeAspectRatio
          ? Math.ceil(width / artwork.juxtaposeAspectRatio + (artwork.juxtaposeFrameChrome || 44))
          : baseHeight;
        frame.style.height = `${fittedHeight}px`;
      };
      resizeFrame();
      mount.replaceChildren(frame);
        comparisonResizeHandler = resizeFrame;
        window.addEventListener("resize", comparisonResizeHandler);
      if (artwork.juxtaposeAspectRatio && "ResizeObserver" in window) {
        comparisonFrameObserver?.disconnect();
        comparisonFrameObserver = new ResizeObserver(resizeFrame);
        comparisonFrameObserver.observe(mount);
      }
      comparison = { embedded: true };
      document.querySelectorAll("[data-compare]").forEach((button) => { button.disabled = true; });
      return;
    }
    if (comparison || comparisonInitializing) return;
    comparisonInitializing = true;
    try {
      const annotationImage = artwork.comparisonImage || await makeAnnotationImage();
      if (!window.juxtapose?.JXSlider) throw new Error("JuxtaposeJS did not load");
      comparison = await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("JuxtaposeJS did not finish loading both images")), 12000);
        new window.juxtapose.JXSlider("#juxtapose-mount", [
          { src: artwork.image, label: "Original", credit: artwork.museum },
          { src: annotationImage, label: "Historical annotations", credit: "Annotations based on the cited sources" }
        ], {
          animate: false,
          showLabels: true,
          showCredits: true,
          startingPosition: "50%",
          makeResponsive: true,
          callback: (instance) => {
            window.clearTimeout(timeout);
            resolve(instance);
          }
        });
      });
      mount.setAttribute("aria-describedby", "annotation-reading");
      const sliderControl = comparison.controller;
      sliderControl.setAttribute("role", "slider");
      sliderControl.setAttribute("tabindex", "0");
      sliderControl.setAttribute("aria-label", "Compare the original painting with historical annotations");
      sliderControl.setAttribute("aria-valuemin", "0");
      sliderControl.setAttribute("aria-valuemax", "100");
      sliderControl.setAttribute("aria-valuenow", "50");
      sliderControl.setAttribute("aria-valuetext", "Half original, half historical annotations");
      const updateSliderAnnouncement = () => {
        const value = Math.round(parseFloat(comparison.getPosition()) || 50);
        sliderControl.setAttribute("aria-valuenow", String(value));
        sliderControl.setAttribute("aria-valuetext", `${value}% original, ${100 - value}% historical annotations`);
      };
      comparison.slider.addEventListener("pointerup", updateSliderAnnouncement);
      comparison.slider.addEventListener("mouseup", updateSliderAnnouncement);
      comparison.slider.addEventListener("touchend", updateSliderAnnouncement);
      sliderControl.addEventListener("keydown", (event) => {
        const current = Math.round(parseFloat(comparison.getPosition()) || 50);
        let next = current;
        if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(1, current - 5);
        else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(99, current + 5);
        else if (event.key === "Home") next = 1;
        else if (event.key === "End") next = 99;
        else return;
        event.preventDefault();
        event.stopPropagation();
        comparison.updateSlider(next, false);
        updateSliderAnnouncement();
      });
      fallback.hidden = true;
      document.querySelectorAll("[data-compare]").forEach((button) => { button.disabled = false; });
    } catch (error) {
      console.warn("JuxtaposeJS comparison is unavailable:", error.message);
      fallback.hidden = false;
      fallback.textContent = "The interactive slider could not load. The original painting and all sourced historical notes remain available below.";
      const image = document.createElement("img");
      image.src = artwork.image;
      image.alt = artwork.imageAlt;
      image.className = "main-artwork";
      const caption = document.createElement("p");
      caption.className = "artwork-caption";
      caption.textContent = `${artwork.title} · ${artwork.artist} · ${artwork.date}`;
      mount.replaceChildren(image, caption);
      document.querySelectorAll("[data-compare]").forEach((button) => { button.disabled = true; });
    } finally {
      comparisonInitializing = false;
    }
  }

  document.querySelectorAll("[data-stage]").forEach((button) => button.addEventListener("click", () => goToStage(button.dataset.stage)));
  document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", (event) => {
    event.preventDefault();
    goToStage(button.dataset.go);
  }));
  document.querySelectorAll("[data-reset]").forEach((button) => button.addEventListener("click", () => {
    if (!window.confirm("Reset this visit and clear your labels from this browser session?")) return;
    if (!artwork) return;
    try { sessionStorage.removeItem(storageKeyFor(artwork.id)); } catch { /* Continue with an in-memory reset. */ }
    visit = emptyVisit();
    document.querySelector("#first-label").value = "";
    document.querySelector("#revised-label").value = "";
    document.querySelector("[data-live-region]").textContent = "This visit has been reset.";
    goToStage(1);
    try { sessionStorage.removeItem(storageKeyFor(artwork.id)); } catch { /* Keep the in-memory reset. */ }
  }));
  document.querySelector("[data-enter]").addEventListener("click", showIntroduction);
  document.querySelectorAll("[data-back-welcome]").forEach((button) => button.addEventListener("click", showWelcome));
  document.querySelector("[data-introduction-continue]").addEventListener("click", showSelection);
  document.querySelector("[data-begin-painting]").addEventListener("click", beginPainting);
  document.querySelector("[data-open-selection]").addEventListener("click", showSelection);
  document.querySelector("#first-label").addEventListener("input", (event) => {
    visit.firstLabel = event.target.value;
    if (visit.firstLabel.trim()) visit.skippedFirst = false;
    saveVisit();
  });
  document.querySelector("#first-label-form").addEventListener("submit", (event) => {
    event.preventDefault();
    visit.firstLabel = document.querySelector("#first-label").value;
    visit.skippedFirst = false;
    saveVisit();
    goToStage(2);
  });
  document.querySelector("[data-skip-writing]").addEventListener("click", () => {
    visit.firstLabel = "";
    visit.skippedFirst = true;
    saveVisit();
    goToStage(2);
  });
  document.querySelector("#revised-label").addEventListener("input", (event) => {
    visit.revisedLabel = event.target.value;
    text("[data-revised-label-display]", visit.revisedLabel.trim() || "Not written yet.");
    visit.completed = false;
    document.querySelector("[data-completion]").hidden = true;
    saveVisit();
  });
  document.querySelector("#revised-label-form").addEventListener("submit", (event) => {
    event.preventDefault();
    visit.revisedLabel = document.querySelector("#revised-label").value;
    visit.completed = true;
    saveVisit();
    updateReconsider();
    document.querySelector("[data-save-status]").textContent = visit.revisedLabel.trim()
      ? "Your revised label is saved for this browser session."
      : "You finished without writing a revised label.";
  });
  document.querySelector("[data-keep-first]").addEventListener("click", () => {
    visit.revisedLabel = visit.firstLabel;
    visit.completed = true;
    saveVisit();
    updateReconsider();
    document.querySelector("[data-save-status]").textContent = visit.firstLabel.trim()
      ? "Your first label is kept as your final response for this browser session."
      : "You chose to finish without writing a label.";
  });
  document.querySelectorAll("[data-compare]").forEach((button) => button.addEventListener("click", () => {
    if (!comparison) return;
    const showOriginal = button.dataset.compare === "original";
    comparison.updateSlider(showOriginal ? 99 : 1, false);
    comparison.leftImage.style.width = showOriginal ? "100%" : "0%";
    comparison.rightImage.style.width = showOriginal ? "0%" : "100%";
    comparison.handle.style.left = showOriginal ? "100%" : "0%";
    comparison.sliderPosition = showOriginal ? "100%" : "0%";
    comparison.controller.setAttribute("aria-valuenow", showOriginal ? "100" : "0");
    comparison.controller.setAttribute("aria-valuetext", showOriginal ? "Original painting only" : "Historical annotations only");
    document.querySelectorAll("[data-compare]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  }));

  document.querySelectorAll("[data-welcome-image]").forEach((img) => { img.src = paintings[0].image; });
  showWelcome();
})();
