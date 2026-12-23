// Compare the source markup rather than translated DOM, preserving focus between refreshes.
const rendered = new WeakMap();
export function setMarkup(element, markup) {
  if (!element || rendered.get(element) === markup) return false;
  rendered.set(element, markup);
  element.innerHTML = markup;
  return true;
}
