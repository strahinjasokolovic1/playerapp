const TIZEN_REMOTE_KEYS = [
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
  'MediaPlay',
  'MediaPause',
  'MediaPlayPause',
  'MediaStop',
  'MediaFastForward',
  'MediaRewind',
  'MediaTrackNext',
  'MediaTrackPrevious',
  'ChannelUp',
  'ChannelDown',
  'VolumeUp',
  'VolumeDown',
  'VolumeMute',
  'Exit',
  'Info',
  'Search',
  'Guide',
  'Tools',
];

export const registerTizenKeys = () => {
  if (typeof window === 'undefined') return;

  const tvInput = (window as any).tizen?.tvinputdevice;
  if (!tvInput) return;

  try {
    const supportedKeyNames = new Set<string>(
      (tvInput.getSupportedKeys?.() || []).map((entry: { name: string }) => entry.name)
    );

    TIZEN_REMOTE_KEYS.forEach((keyName) => {
      if (supportedKeyNames.size > 0 && !supportedKeyNames.has(keyName)) return;
      try {
        tvInput.registerKey(keyName);
      } catch (e) {}
    });
  } catch (e) {}
};

const getKeyDetails = (e: KeyboardEvent) => {
  const code = e.keyCode || e.which;
  const key = e.key || '';
  const nativeCode = e.code || '';
  return {
    code,
    key,
    nativeCode,
    normalizedKey: key.toLowerCase(),
    normalizedCode: nativeCode.toLowerCase(),
  };
};

export const isBackKey = (e: KeyboardEvent): boolean => {
  const { code, key, normalizedKey, normalizedCode } = getKeyDetails(e);

  const activeEl = document.activeElement;
  const isInputFocused =
    activeEl &&
    (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || (activeEl as HTMLElement).isContentEditable);

  if (key === 'Backspace' && isInputFocused) {
    return false;
  }

  return (
    code === 10009 ||
    code === 461 ||
    code === 27 ||
    code === 8 ||
    normalizedKey === 'escape' ||
    normalizedKey === 'backspace' ||
    normalizedKey === 'back' ||
    normalizedKey === 'return' ||
    normalizedKey === 'goback' ||
    normalizedKey === 'browserback' ||
    normalizedKey === 'xf86back' ||
    normalizedCode === 'browserback'
  );
};

export const isChannelUpKey = (e: KeyboardEvent): boolean => {
  const { code, normalizedKey, normalizedCode } = getKeyDetails(e);
  return (
    code === 427 ||
    code === 33 ||
    normalizedKey === 'pageup' ||
    normalizedKey === 'channelup' ||
    normalizedCode === 'channelup'
  );
};

export const isChannelDownKey = (e: KeyboardEvent): boolean => {
  const { code, normalizedKey, normalizedCode } = getKeyDetails(e);
  return (
    code === 428 ||
    code === 34 ||
    normalizedKey === 'pagedown' ||
    normalizedKey === 'channeldown' ||
    normalizedCode === 'channeldown'
  );
};

export const isMediaPlayPauseKey = (e: KeyboardEvent): boolean => {
  const { code, normalizedKey, normalizedCode } = getKeyDetails(e);
  return (
    code === 179 ||
    code === 19 ||
    code === 10252 ||
    normalizedKey === 'mediaplaypause' ||
    normalizedKey === 'playpause' ||
    normalizedCode === 'mediaplaypause'
  );
};

export const isMediaFastForwardKey = (e: KeyboardEvent): boolean => {
  const { normalizedKey, normalizedCode } = getKeyDetails(e);
  return normalizedKey === 'mediafastforward' || normalizedCode === 'mediafastforward';
};

export const isMediaRewindKey = (e: KeyboardEvent): boolean => {
  const { normalizedKey, normalizedCode } = getKeyDetails(e);
  return normalizedKey === 'mediarewind' || normalizedCode === 'mediarewind';
};
