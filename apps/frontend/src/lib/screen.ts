/** Scrolls the screen area back to its top: it scrolls, not the window (App.css, AppShell). */
export const scrollScreenToTop = () => document.querySelector('.shell__main')?.scrollTo(0, 0);
