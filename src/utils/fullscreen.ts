export const toggleDocumentFullscreen = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch((err) => {
      console.warn('Fullscreen request failed:', err);
    });
    return;
  }

  if (document.exitFullscreen) {
    document.exitFullscreen().catch((err) => {
      console.warn('Exit fullscreen failed:', err);
    });
  }
};

export const clickAppFullscreenButton = () => {
  const button = document.querySelector<HTMLElement>('[data-tv-action="app-fullscreen"]');
  if (button) {
    button.click();
    return;
  }
  toggleDocumentFullscreen();
};
