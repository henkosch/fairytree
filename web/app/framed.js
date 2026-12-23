/* Whether the page stands in a frame of another one, as in Home Assistant: then what a phone covers at its edges is
 * not ours to keep away from (css/base.css). Before anything is drawn, so that nothing moves afterwards. */
document.documentElement.classList.toggle('framed', window !== window.top);
