export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PlatformInfo {
  isIOS: boolean;
  isAndroid: boolean;
  isChrome: boolean;
  isEdge: boolean;
  isFirefox: boolean;
  isSafari: boolean;
  isInIframe: boolean;
}

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
}

export function detectPlatformFromUserAgent(
  userAgent: string,
  isInIframe = false
): PlatformInfo {
  const ua = userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isEdge = /edg\/|edga\/|edgios\//.test(ua);
  const isChrome = (/chrome|crios/.test(ua) && !isEdge && !/opr\/|samsungbrowser/.test(ua));
  const isFirefox = /firefox|fxios/.test(ua);
  const isSafari = /safari/.test(ua) && !/chrome|crios|android|edg|fxios/.test(ua);

  return {
    isIOS,
    isAndroid,
    isChrome,
    isEdge,
    isFirefox,
    isSafari,
    isInIframe,
  };
}

export function getRuntimePlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return detectPlatformFromUserAgent('', false);
  }
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return detectPlatformFromUserAgent(navigator.userAgent || '', inIframe);
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    nav.standalone === true
  );
}

export function validateWebManifest(manifest: unknown): ManifestValidationResult {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['Manifest deve ser um objeto JSON válido.'] };
  }

  const m = manifest as Record<string, unknown>;
  const requiredStrings = ['id', 'name', 'short_name', 'start_url', 'scope', 'display', 'theme_color', 'background_color'];
  for (const key of requiredStrings) {
    if (typeof m[key] !== 'string' || !(m[key] as string).trim()) {
      errors.push(`Campo obrigatório ausente ou inválido: ${key}`);
    }
  }

  if (typeof m.short_name === 'string' && m.short_name.length > 12) {
    errors.push('short_name deve ter no máximo 12 caracteres.');
  }

  if (typeof m.display === 'string' && !['standalone', 'fullscreen', 'minimal-ui'].includes(m.display)) {
    errors.push('display deve ser standalone, fullscreen ou minimal-ui.');
  }

  const icons = m.icons;
  if (!Array.isArray(icons) || icons.length === 0) {
    errors.push('icons deve conter pelo menos ícones 192x192 e 512x512.');
  } else {
    const has192Any = icons.some(
      (i) => i?.sizes === '192x192' && i?.type === 'image/png' && (i?.purpose === 'any' || !i?.purpose)
    );
    const has512Any = icons.some(
      (i) => i?.sizes === '512x512' && i?.type === 'image/png' && (i?.purpose === 'any' || !i?.purpose)
    );
    const has512Maskable = icons.some(
      (i) => i?.sizes === '512x512' && i?.type === 'image/png' && i?.purpose === 'maskable'
    );
    const hasCombinedPurpose = icons.some(
      (i) => typeof i?.purpose === 'string' && i.purpose.includes('any') && i.purpose.includes('maskable')
    );

    if (!has192Any) errors.push('Falta ícone PNG 192x192 com purpose "any".');
    if (!has512Any) errors.push('Falta ícone PNG 512x512 com purpose "any".');
    if (!has512Maskable) errors.push('Falta ícone PNG 512x512 com purpose "maskable".');
    if (hasCombinedPurpose) errors.push('Não misture "any maskable" no mesmo ícone.');
  }

  const rawText = JSON.stringify(m).toLowerCase();
  if (rawText.includes('aistudio.google.com')) {
    errors.push('Manifest não deve apontar para o Google AI Studio.');
  }

  return { valid: errors.length === 0, errors };
}

// Early global capture store so beforeinstallprompt is never missed before React mounts
declare global {
  interface Window {
    __geoHunterDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function captureEarlyInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    window.__geoHunterDeferredPrompt = e as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    window.__geoHunterDeferredPrompt = null;
  });
}
