/*
 * Optional music backend address.
 *
 * When this repository is served by `npm start`, the Node server injects
 * window.YUNMO_MUSIC_API = "/api" for you. On a static host, leave this empty
 * to use the built-in legacy fallback, or set the base URL of a deployed Node
 * backend:
 *
 *   window.YUNMO_MUSIC_API = "https://your-music-backend.example.com/api";
 */
window.YUNMO_MUSIC_API = window.YUNMO_MUSIC_API || "";
