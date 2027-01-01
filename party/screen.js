// What kind of screen this is: 'tv', 'phone' (tablets too) or 'computer'.
// `nav` is the browser's navigator, and `coarse` is whether its main pointer is a finger.
// The TV loads this, so no ?. or ??, .at(), replaceChildren() or Object.fromEntries().

// Samsung and LG TVs say SMART-TV and SmartTV, Fire TVs have models starting AFT, and most others
// have TV somewhere in the name. Consoles count, because they're plugged into one.
const TV = /smart-?tv|\btv\b|googletv|appletv|hbbtv|web0s|netcast|viera|bravia|vidaa|chromecast|crkey|roku|\bAFT[A-Z0-9]+\b|playstation|xbox/i;

export function screenKind(nav, coarse) {
  const agent = nav.userAgent, touch = nav.maxTouchPoints > 0;
  if (TV.test(agent)) return 'tv';
  if (/tizen/i.test(agent) && !/mobile/i.test(agent)) return 'tv';
  // An Android box under a TV, named like a tablet but with nothing to touch.
  if (/android/i.test(agent) && !/mobile/i.test(agent) && !touch) return 'tv';
  if (/android|iphone|ipad|ipod|mobile/i.test(agent)) return 'phone';
  // iPads say they're Macs, but no Mac has a touch screen.
  if (/macintosh/i.test(agent) && nav.maxTouchPoints > 1) return 'phone';
  // Laptops and whiteboards can have touch screens too, so ask.
  if (/windows|cros/i.test(agent)) return 'computer';
  // Android asking for a site's desktop version says it's Linux.
  return touch && coarse ? 'phone' : 'computer';
}
