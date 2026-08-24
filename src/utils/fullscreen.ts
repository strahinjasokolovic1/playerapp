type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitCancelFullScreen?: () => void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
  webkitRequestFullScreen?: () => void;
};

export const getFullscreenElement = () => {
  const doc = document as FullscreenDocument;
  return document.fullscreenElement || doc.webkitFullscreenElement || null;
};

export const toggleDocumentFullscreen = () => {
  document.body.classList.remove('ibo-app-fullscreen');

  const doc = document as FullscreenDocument;
  if (getFullscreenElement()) {
    const exit =
      document.exitFullscreen?.bind(document) ||
      doc.webkitExitFullscreen?.bind(doc) ||
      doc.webkitCancelFullScreen?.bind(doc);
    if (!exit) return;
    Promise.resolve(exit()).catch((err) => {
      console.warn('Exit fullscreen failed:', err);
    });
    return;
  }

  const root = document.documentElement as FullscreenElement;
  const request =
    root.requestFullscreen?.bind(root) ||
    root.webkitRequestFullscreen?.bind(root) ||
    root.webkitRequestFullScreen?.bind(root);
  if (!request) return;

  Promise.resolve(request.call(root)).catch((err) => {
    console.warn('Fullscreen request failed:', err);
  });
};
