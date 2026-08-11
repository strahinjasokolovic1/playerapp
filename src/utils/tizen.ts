// Tizen TV & Smart TV Remote Helper
export const registerTizenKeys = () => {
  if (typeof window !== 'undefined' && (window as any).tizen && (window as any).tizen.tvinputdevice) {
    const keysToRegister = [
      'MediaPlay',
      'MediaPause',
      'MediaPlayPause',
      'MediaStop',
      'MediaFastForward',
      'MediaRewind',
      '33', // ChannelUp / PageUp
      '34', // ChannelDown / PageDown
      '10009', // Tizen Return / Back key
      'Return',
      'Back',
      '461', // LG webOS Back key
      'XF86Back',
    ];

    keysToRegister.forEach((keyName) => {
      try {
        (window as any).tizen.tvinputdevice.registerKey(keyName);
      } catch (e) {
        // Ignored if key unavailable
      }
    });
  }
};

export const isBackKey = (e: KeyboardEvent): boolean => {
  const code = e.keyCode || e.which;
  const key = e.key;

  // Check if user is typing in an input field or text area
  const activeEl = document.activeElement;
  const isInputFocused =
    activeEl &&
    (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || (activeEl as HTMLElement).isContentEditable);

  // If backspace is pressed inside an input field, let normal typing/backspacing work
  if (key === 'Backspace' && isInputFocused) {
    return false;
  }

  return (
    code === 10009 || // Samsung Tizen Return / Back
    code === 461 || // LG webOS Back
    code === 27 || // Escape
    code === 8 || // Backspace
    key === 'Escape' ||
    key === 'Backspace' ||
    key === 'Return' ||
    key === 'Back' ||
    key === 'GoBack' ||
    key === 'XF86Back'
  );
};

export const isChannelUpKey = (e: KeyboardEvent): boolean => {
  const code = e.keyCode || e.which;
  const key = e.key;
  return code === 427 || code === 33 || code === 38 || key === 'PageUp' || key === 'ChannelUp';
};

export const isChannelDownKey = (e: KeyboardEvent): boolean => {
  const code = e.keyCode || e.which;
  const key = e.key;
  return code === 428 || code === 34 || code === 40 || key === 'PageDown' || key === 'ChannelDown';
};

