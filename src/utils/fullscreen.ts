type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitCancelFullScreen?: () => void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  webkitRequestFullScreen?: () => void;
};

export type FullscreenUiState = {
  armed: boolean;
  blockedByExtension: boolean;
};

type UiListener = (state: FullscreenUiState) => void;

const uiListeners = new Set<UiListener>();
let uiState: FullscreenUiState = { armed: false, blockedByExtension: false };

const emitUi = (next: FullscreenUiState) => {
  uiState = next;
  uiListeners.forEach((listener) => listener(uiState));
};

export const subscribeFullscreenUi = (listener: UiListener) => {
  uiListeners.add(listener);
  listener(uiState);
  return () => {
    uiListeners.delete(listener);
  };
};

export const getFullscreenElement = () => {
  const doc = document as FullscreenDocument;
  return document.fullscreenElement || doc.webkitFullscreenElement || null;
};

const isFullscreenBlockedError = (err: unknown) => {
  const message = err instanceof Error ? err.message : String(err || '');
  return /user gesture|Permission check|Browser Locker|fullscreen/i.test(message);
};

const exitDocumentFullscreen = () => {
  const doc = document as FullscreenDocument;
  const exit =
    document.exitFullscreen?.bind(document) ||
    doc.webkitExitFullscreen?.bind(doc) ||
    doc.webkitCancelFullScreen?.bind(doc);
  if (!exit) return Promise.resolve();
  return Promise.resolve(exit()).catch(() => undefined);
};

const requestDocumentFullscreen = () => {
  document.body.classList.remove('ibo-app-fullscreen');
  const root = document.documentElement as FullscreenElement;
  const request =
    root.requestFullscreen?.bind(root) ||
    root.webkitRequestFullscreen?.bind(root) ||
    root.webkitRequestFullScreen?.bind(root);
  if (!request) {
    return Promise.reject(new Error('Fullscreen API unavailable'));
  }
  return Promise.resolve(request.call(root));
};

/** Navbar / TV click — this path has a real user gesture. */
export const toggleDocumentFullscreen = () => {
  document.body.classList.remove('ibo-app-fullscreen');
  if (getFullscreenElement()) {
    emitUi({ armed: false, blockedByExtension: false });
    void exitDocumentFullscreen();
    return;
  }
  void requestDocumentFullscreen().catch((err) => {
    if (isFullscreenBlockedError(err)) {
      emitUi({ armed: true, blockedByExtension: /Browser Locker/i.test(String(err)) });
      return;
    }
  });
};

/**
 * Phone remote cannot call requestFullscreen: Chrome requires a gesture on this tab,
 * and security extensions treat unattended fullscreen as a browser locker.
 * Arm a one-click / F11 confirm on the TV instead of calling the API.
 */
export const armRemoteFullscreenToggle = () => {
  document.body.classList.remove('ibo-app-fullscreen');
  if (getFullscreenElement()) {
    emitUi({ armed: false, blockedByExtension: false });
    void exitDocumentFullscreen();
    return;
  }
  emitUi({ armed: true, blockedByExtension: false });
};

export const confirmArmedFullscreen = (event?: Event) => {
  if (!event?.isTrusted) return;
  if (!(event instanceof MouseEvent) && !(event instanceof PointerEvent)) return;
  emitUi({ armed: false, blockedByExtension: false });
  void requestDocumentFullscreen().catch((err) => {
    emitUi({
      armed: true,
      blockedByExtension: isFullscreenBlockedError(err),
    });
  });
};

export const dismissArmedFullscreen = () => {
  emitUi({ armed: false, blockedByExtension: false });
};

if (typeof window !== 'undefined') {
  const clearIfNativeFullscreen = () => {
    if (getFullscreenElement()) {
      emitUi({ armed: false, blockedByExtension: false });
    }
  };
  document.addEventListener('fullscreenchange', clearIfNativeFullscreen);
  document.addEventListener('webkitfullscreenchange', clearIfNativeFullscreen);
  window.addEventListener('keydown', (event) => {
    if (!event.isTrusted || event.key !== 'F11') return;
    emitUi({ armed: false, blockedByExtension: false });
  });
}
