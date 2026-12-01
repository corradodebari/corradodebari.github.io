// Select the first content image in document order, ignoring badges and examples.
export function firstPaperImage(source) {
  const content = source.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, '');
  const images = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>|!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s]+?))(?:\s+["'][^\n]*?["'])?\s*\)/gi;
  for (const match of content.matchAll(images)) {
    const src = (match[1] || match[2] || match[3]).replaceAll('&amp;', '&');
    if (/shields\.io|badge\.fury\.io|\/badge(?:s)?\//i.test(src)) continue;
    return src;
  }
  return null;
}
