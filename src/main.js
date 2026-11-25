// App entry point. Wires the scorecard UI to the game state.

// Register the service worker for offline support. Registered with a
// relative path so the app also works when hosted under a subpath
// (e.g. GitHub Pages project sites).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}
