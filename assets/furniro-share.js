const COPIED_MESSAGE_DURATION = 2000;

/**
 * Shares a product link. Opens the device's share sheet when there is one,
 * otherwise copies the link and shows a short message.
 *
 * Attributes: data-url (relative or absolute), data-title, data-copied-label.
 */
class FurniroShare extends HTMLElement {
  /** @type {number | undefined} */
  #timeout;

  connectedCallback() {
    this.addEventListener('click', this.#handleClick);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#handleClick);
    clearTimeout(this.#timeout);
  }

  #handleClick = async (/** @type {MouseEvent} */ event) => {
    if (!(event.target instanceof Element) || !event.target.closest('button')) return;

    const url = new URL(this.dataset.url ?? '', window.location.origin).href;

    try {
      if (navigator.share) {
        await navigator.share({ title: this.dataset.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        this.#showCopied();
      }
    } catch (error) {
      // AbortError = the customer closed the share sheet
      if (error?.name !== 'AbortError') console.warn('[furniro-share]', error);
    }
  };

  #showCopied() {
    const status = this.querySelector('[role="status"]');
    if (!status) return;

    clearTimeout(this.#timeout);
    status.textContent = this.dataset.copiedLabel ?? '';
    this.#timeout = setTimeout(() => {
      status.textContent = '';
    }, COPIED_MESSAGE_DURATION);
  }
}

if (!customElements.get('furniro-share')) {
  customElements.define('furniro-share', FurniroShare);
}
