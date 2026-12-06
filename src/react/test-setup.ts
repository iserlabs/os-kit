/* Browser pieces jsdom does not have, for the kit's own React tests. */
if (typeof window !== "undefined") {
  if (!window.matchMedia) {
    window.matchMedia = (q: string) =>
      ({
        matches: false,
        media: q,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        onchange: null,
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList;
  }
  const D = window.HTMLDialogElement?.prototype;
  if (D && !D.showModal) {
    D.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    D.close = function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
  }
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  if (!(globalThis as { CSS?: unknown }).CSS) (globalThis as { CSS?: unknown }).CSS = { escape: (s: string) => s };
}
