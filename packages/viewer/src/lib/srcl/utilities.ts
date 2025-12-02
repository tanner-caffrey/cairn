export function classNames(...args: (string | undefined | null | false)[]): string {
  return args.filter(Boolean).join(" ");
}

export function noop(): null {
  return null;
}

export function isFocusableElement(element: Element | null): element is HTMLElement {
  if (!element || !(element instanceof HTMLElement)) return false;

  const focusableTags = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"];
  const hasTabIndex = element.hasAttribute("tabindex") && element.tabIndex >= 0;
  const isFocusableTag = focusableTags.includes(element.tagName);
  const isContentEditable = element.isContentEditable;
  const isDisabled =
    element instanceof HTMLButtonElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
      ? element.disabled
      : false;

  return (isFocusableTag || hasTabIndex || isContentEditable) && !isDisabled;
}

export function findNextFocusable(
  current: Element | null,
  direction: "next" | "previous" = "next"
): HTMLElement | null {
  if (!current) return null;

  const focusables = Array.from(
    document.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter(isFocusableElement);

  const currentIndex = focusables.indexOf(current as HTMLElement);
  if (currentIndex === -1) return null;

  const nextIndex =
    direction === "next"
      ? (currentIndex + 1) % focusables.length
      : (currentIndex - 1 + focusables.length) % focusables.length;

  return focusables[nextIndex] || null;
}

export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): T & { flush: () => void } {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;

  const debounced = ((...args: Parameters<T>) => {
    lastArgs = args;
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => {
      func(...args);
      timeout = null;
    }, wait);
  }) as T & { flush: () => void };

  debounced.flush = () => {
    if (timeout && lastArgs) {
      clearTimeout(timeout);
      func(...lastArgs);
      timeout = null;
    }
  };

  return debounced;
}
