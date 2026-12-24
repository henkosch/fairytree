/* For what costs something only while somebody can see it. */

/** Calls begin() whenever the element is in the window, in a tab that is looked at; what that returns is called when it
 * is not any more. Returns what ends all of it. */
export function whileVisible(element, begin) {
  let end = null;
  let isInWindow = false;
  function follow() {
    const isSeen = isInWindow && !document.hidden;
    if (isSeen === !!end) return;
    if (isSeen) end = begin();
    else {
      end();
      end = null;
    }
  }
  const watching = new IntersectionObserver(entries => {
    isInWindow = entries.at(-1).isIntersecting;
    follow();
  });
  watching.observe(element);
  document.addEventListener('visibilitychange', follow);
  return () => {
    watching.disconnect();
    document.removeEventListener('visibilitychange', follow);
    end?.();
    end = null;
  };
}
