/** No-op window show shim for DEV browser mode. */
export async function showMainWindowShim(): Promise<void> {
  // Nothing to show in a plain browser tab.
}

/** No-op window theme shim for DEV browser mode. */
export async function setWindowThemeShim(_theme: 'light' | 'dark' | null): Promise<void> {
  // Browser chrome follows CSS data-theme; no native titlebar.
}
