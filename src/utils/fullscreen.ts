type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitCancelFullScreen?: () => void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  webkitRequestFullScreen?: () => void;
};

export const getFullscreenElement = () => {
  const doc = document as FullscreenDocument;
  return document.fullscreenElement || doc.webkitFullscreenElement || null;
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

export const toggleDocumentFullscreen = () => {
  if (getFullscreenElement()) {
    void exitDocumentFullscreen();
    return;
  }
  void requestDocumentFullscreen().catch((err) => {
    console.warn('Fullscreen request was rejected by the browser:', err);
  });
};

export const enterDocumentFullscreen = () => {
  if (getFullscreenElement()) return;
  void requestDocumentFullscreen().catch(() => undefined);
};
