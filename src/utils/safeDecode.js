// decodeURIComponent that never throws. A hash like "#%E0%A4%A" (a link cut off
// mid-escape, or a hand-typed "#%") is malformed and makes the real
// decodeURIComponent throw a URIError, which would take the whole page down
// during render/effects. A bad hash simply means "no such section".
export function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
