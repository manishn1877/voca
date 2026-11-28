#!/usr/bin/env python3
"""Builds the page GitHub Pages publishes:  site/index.html (legacy single-file app)  ->  _site/index.html

The app grew as one 876 KB HTML file that is edited by hand. Instead of rewriting it, this script lets us move
code OUT of it one piece at a time:
  * MODULES   - a region of the big file is replaced by a real source file under src/ (testable, reviewable)
  * PATCHES   - small exact-text fixes
Every anchor must match exactly once, otherwise the build FAILS LOUDLY (so a future hand-edit of the big file
can never silently undo a fix). Run:  python3 tools/build_site.py [out_dir]   (default: _site)
"""
import pathlib, sys, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_HTML = ROOT / 'site' / 'index.html'

# (start marker, end marker (kept), replacement file).  Region = [start, end)
MODULES = [
    ('/* VocaWhisper: OpenAI Whisper running inside the browser', '/* chat underlines + correct icon', 'src/whisper.js'),
]

PATCHES = [
    # privacy: sentences were sent to the public LanguageTool server by default. Now opt-in (toggle already exists in Settings).
    ("const DEF = { lt: true, dict: true, neural: false };",
     "const DEF = { lt: false, dict: true, neural: false };"),
    # a browser-speech failure used to make Whisper the permanent engine even for plain permission problems
    ("        try { localStorage.setItem('voca.sttfb', '1'); } catch {}\n        toast('Your browser\\u2019s speech service is not working",
     "        try { window.VocaWhisper.noteFallback(failed === 'denied' ? 'denied' : failed); } catch {}\n        toast('Your browser\\u2019s speech service is not working"),
    ("R.swapped = true; R.fin = true; try { localStorage.setItem('voca.sttfb', '1'); } catch (x) {}",
     "R.swapped = true; R.fin = true; try { window.VocaWhisper.noteFallback(e.error === 'not-allowed' ? 'denied' : e.error === 'service-not-allowed' ? 'service' : e.error); } catch (x) {}"),
    # clearer message for pages served over plain http (browsers hide the microphone there)
    ("    nospeech: 'I could not hear you. Move closer to the mic, speak right after the beep, and try again.'\n  };",
     "    nospeech: 'I could not hear you. Move closer to the mic, speak right after the beep, and try again.',\n"
     "    insecure: 'Browsers only allow the microphone on secure pages. Open Voca from its https:// address (or http://localhost).'\n  };"),
    # the service-worker registration had been stripped by bundle.py, leaving a dangling `if` -> the app was never installable/offline
    ("if ('serviceWorker' in navigator && location.protocol !== 'file:') \ntry { navigator.storage",
     "if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});\ntry { navigator.storage"),
    # accessibility: the main text box had only a placeholder (screen readers announce "edit text" with no name)
    ('<input id="typedInput" placeholder="No mic? Type here instead…" maxlength="500">',
     '<input id="typedInput" aria-label="Type your message" placeholder="No mic? Type here instead…" maxlength="500">'),
    # scoring consistency: speech-recogniser confidence measures how clear the audio was to the ENGINE, not pronunciation.
    # It made the overall score differ between Chrome (has confidence) and Whisper (has none) for identical speech.
    ("const parts = [gScore, vScore, fScore].concat(pScore != null ? [pScore] : []);",
     "const parts = [gScore, vScore, fScore]; /* recogniser confidence is NOT pronunciation: kept in scores.pronunciation for display only */"),
]

def once(text, needle, what):
    n = text.count(needle)
    if n != 1:
        sys.exit(f'build_site: anchor for "{what}" matched {n} times (expected exactly 1). The big HTML file changed - update tools/build_site.py.')
    return text

def build(html):
    for start, end, path in MODULES:
        once(html, start, 'module start ' + path); once(html, end, 'module end ' + path)
        a = html.index(start); b = html.index(end)
        assert a < b, path
        code = (ROOT / path).read_text()
        assert '</script' not in code.lower(), path + ' must not contain </script'
        html = html[:a] + code.rstrip() + '\n\n' + html[b:]
    for old, new in PATCHES:
        once(html, old, old[:60].replace('\n', ' '))
        html = html.replace(old, new)
    return html

if __name__ == '__main__':
    out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '_site'
    out.mkdir(parents=True, exist_ok=True)
    built = build(SRC_HTML.read_text())
    (out / 'index.html').write_text(built)
    sw = SRC_HTML.parent / 'sw.js'
    if sw.exists(): (out / 'sw.js').write_text(sw.read_text())
    print(f'built {out/"index.html"}  ({len(built)//1024} KB, was {SRC_HTML.stat().st_size//1024} KB)')
