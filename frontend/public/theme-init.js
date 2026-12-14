// Runs before the first paint so a page saved as light does not flash dark.
// A separate file, because the Content-Security-Policy blocks inline scripts.
// The key must match THEME_STORAGE_KEY in src/utils/theme.js.
try {
  if (window.localStorage.getItem('kreniter-theme') === 'light') {
    document.documentElement.setAttribute('data-theme', 'light')
  }
} catch {
  // Storage is not available: the page starts in the default dark theme
}
