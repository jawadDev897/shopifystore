const SCROLL_SETTLE_DELAY = 120;
const DEFAULT_SPEED_SECONDS = 5;

/** @returns {boolean} */
function motionAllowed() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Rooms inspiration slider.
 *
 * Everything follows one number: the active index. Buttons, dots, arrow keys,
 * autoplay and the theme editor all call goTo(index). When the customer swipes,
 * the index is read back from the scroll position.
 *
 * Markup: [data-track] holds the [data-slide] cards; [data-next] and [data-dot]
 * are optional controls. Attributes: data-autoplay ("true"/"false"),
 * data-speed (seconds).
 */
class FurniroInspiration extends HTMLElement {
  /** @type {HTMLElement | null} */
  #track = null;
  /** @type {HTMLElement[]} */
  #slides = [];
  /** @type {HTMLElement[]} */
  #dots = [];
  #current = 0;
  #hovered = false;
  #focused = false;
  /** @type {number | undefined} */
  #autoplayTimer;
  /** @type {number | undefined} */
  #scrollTimer;

  connectedCallback() {
    this.#track = this.querySelector('[data-track]');
    this.#slides = Array.from(this.querySelectorAll('[data-slide]'));
    this.#dots = Array.from(this.querySelectorAll('[data-dot]'));

    // A single card has nothing to slide to
    if (!this.#track || this.#slides.length < 2) return;

    this.addEventListener('click', this.#handleClick);
    this.addEventListener('keydown', this.#handleKeydown);
    this.addEventListener('pointerenter', this.#handlePointerEnter);
    this.addEventListener('pointerleave', this.#handlePointerLeave);
    this.addEventListener('focusin', this.#handleFocusIn);
    this.addEventListener('focusout', this.#handleFocusOut);
    this.#track.addEventListener('scroll', this.#handleScroll, { passive: true });
    document.addEventListener('shopify:block:select', this.#handleBlockSelect);

    this.#current = Math.max(
      0,
      this.#slides.findIndex((slide) => slide.classList.contains('is-active'))
    );
    this.#update();
    this.#syncAutoplay();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#handleClick);
    this.removeEventListener('keydown', this.#handleKeydown);
    this.removeEventListener('pointerenter', this.#handlePointerEnter);
    this.removeEventListener('pointerleave', this.#handlePointerLeave);
    this.removeEventListener('focusin', this.#handleFocusIn);
    this.removeEventListener('focusout', this.#handleFocusOut);
    this.#track?.removeEventListener('scroll', this.#handleScroll);
    document.removeEventListener('shopify:block:select', this.#handleBlockSelect);
    clearInterval(this.#autoplayTimer);
    clearTimeout(this.#scrollTimer);
  }

  /**
   * Makes a card active and scrolls it to the start of the slider.
   * Past the last card it goes back to the first, and the other way round.
   * @param {number} index
   */
  goTo(index) {
    const track = this.#track;
    const total = this.#slides.length;
    if (!track || total === 0) return;

    this.#current = ((index % total) + total) % total;
    this.#update();

    // Read after #update(): the active card is wider now, so positions have changed
    const slide = this.#slides[this.#current];
    if (!slide) return;

    track.scrollTo({
      left: slide.offsetLeft - this.#startPadding(),
      behavior: motionAllowed() ? 'smooth' : 'instant',
    });
  }

  /** Puts the active class on the current card and marks the current dot. */
  #update() {
    this.#slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === this.#current);
    });
    this.#dots.forEach((dot, i) => {
      dot.setAttribute('aria-current', String(i === this.#current));
    });
  }

  /** After a swipe: the card closest to the start becomes the active one. */
  #syncFromScroll() {
    const track = this.#track;
    if (!track) return;

    const position = track.scrollLeft + this.#startPadding();
    let closest = 0;
    this.#slides.forEach((slide, i) => {
      const distance = Math.abs(slide.offsetLeft - position);
      const best = Math.abs((this.#slides[closest]?.offsetLeft ?? 0) - position);
      if (distance < best) closest = i;
    });

    // goTo() also lines the card up again, because its width has changed
    if (closest !== this.#current) this.goTo(closest);
  }

  /** @returns {number} The track's left padding: where a card should stop. */
  #startPadding() {
    if (!this.#track) return 0;
    return parseFloat(getComputedStyle(this.#track).paddingInlineStart) || 0;
  }

  /** Runs autoplay only when it is on and nobody is using the slider. */
  #syncAutoplay() {
    clearInterval(this.#autoplayTimer);

    const designMode = /** @type {any} */ (window).Shopify?.designMode;
    if (this.dataset.autoplay !== 'true' || designMode || !motionAllowed()) return;
    if (this.#hovered || this.#focused) return;

    const seconds = Number(this.dataset.speed) || DEFAULT_SPEED_SECONDS;
    this.#autoplayTimer = window.setInterval(() => this.goTo(this.#current + 1), seconds * 1000);
  }

  #handleClick = (/** @type {MouseEvent} */ event) => {
    if (!(event.target instanceof Element)) return;

    if (event.target.closest('[data-next]')) {
      this.goTo(this.#current + 1);
      return;
    }

    const dot = event.target.closest('[data-dot]');
    if (dot instanceof HTMLElement) {
      this.goTo(Number(dot.dataset.index));
      return;
    }

    // A click on a smaller card makes it the active one
    const slide = event.target.closest('[data-slide]');
    if (slide instanceof HTMLElement && !slide.classList.contains('is-active')) {
      this.goTo(Number(slide.dataset.index));
    }
  };

  #handleKeydown = (/** @type {KeyboardEvent} */ event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;

    event.preventDefault();
    this.goTo(this.#current + (event.key === 'ArrowRight' ? 1 : -1));

    // Keep keyboard focus on the dot of the card that is now active
    if (event.target instanceof Element && event.target.closest('[data-dot]')) {
      this.#dots[this.#current]?.focus();
    }
  };

  #handleScroll = () => {
    // Scroll fires many times per swipe; wait until it stops
    clearTimeout(this.#scrollTimer);
    this.#scrollTimer = window.setTimeout(() => this.#syncFromScroll(), SCROLL_SETTLE_DELAY);
  };

  #handlePointerEnter = () => {
    this.#hovered = true;
    this.#syncAutoplay();
  };

  #handlePointerLeave = () => {
    this.#hovered = false;
    this.#syncAutoplay();
  };

  #handleFocusIn = () => {
    this.#focused = true;
    this.#syncAutoplay();
  };

  #handleFocusOut = (/** @type {FocusEvent} */ event) => {
    // Moving focus between buttons inside the slider is not leaving it
    this.#focused = event.relatedTarget instanceof Node && this.contains(event.relatedTarget);
    this.#syncAutoplay();
  };

  /** Theme editor: selecting a Room block shows that card. */
  #handleBlockSelect = (/** @type {Event} */ event) => {
    const blockId = /** @type {CustomEvent} */ (event).detail?.blockId;
    const index = this.#slides.findIndex((slide) => slide.dataset.blockId === blockId);
    if (index !== -1) this.goTo(index);
  };
}

if (!customElements.get('furniro-inspiration')) {
  customElements.define('furniro-inspiration', FurniroInspiration);
}
