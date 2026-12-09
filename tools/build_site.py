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
    ('/* Offline English analyzer: works with no API key.', '</script>\n<script>\n/* Drill content for Voca.', 'src/analyzer.js'),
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
    # characters: 9 ids were used by two DIFFERENT characters (mei, luna, ren, yuki, akira, daichi, kuro, emi, jin). byId() returns the
    # first one, so the second persona could never be opened by id and shared the first one's saved chats and scripted lines.
    ("PRESETS.forEach((p) => { p.cat = p.cat || (p.anime ? 'Anime-style' : CATS[p.id] || 'Everyday roles'); });",
     "{ const seen = {}; PRESETS.forEach((p) => { if (seen[p.id]) p.id = p.id + '_' + (++seen[p.id]); else seen[p.id] = 1; }); } /* make every character id unique */\n"
     "PRESETS.forEach((p) => { p.cat = p.cat || (p.anime ? 'Anime-style' : CATS[p.id] || 'Everyday roles'); });"),
    # MIC CONFLICT (Android Chrome): the level meter opened a SECOND microphone stream next to browser speech recognition.
    # Android lets only one app record, so Google's speech service failed with "cannot record now as Chrome is recording".
    # On phones/tablets we now animate a synthetic level instead; desktop keeps the real level meter.
    ("    try { r.start(); startLevel(); } catch (e) { reject(e); }",
     "    try {\n"
     "      r.start();\n"
     "      if (/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1) {\n"
     "        const lv = (v) => { const el = document.getElementById('avYou'); if (el) el.style.setProperty('--lvl', v); document.documentElement.style.setProperty('--lvl', v); };\n"
     "        const iv = setInterval(() => lv((0.15 + Math.random() * 0.5).toFixed(2)), 120);\n"
     "        lvlStop = () => { clearInterval(iv); lv(0); lvlStop = null; };\n"
     "      } else startLevel();\n"
     "    } catch (e) { reject(e); }"),
    # if the browser engine reports a microphone problem, let Whisper try (it opens the mic itself, alone)
    ("(failed === 'network' || failed === 'denied' || failed === 'unsupported')) {\n        try { window.VocaWhisper.noteFallback",
     "(failed === 'network' || failed === 'denied' || failed === 'unsupported' || failed === 'nomic')) {\n        try { window.VocaWhisper.noteFallback"),
    # let the page use the full screen on notched phones (needed for env(safe-area-inset-*))
    ('<meta name="viewport" content="width=device-width, initial-scale=1">',
     '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'),
]

# CSS files injected as the LAST <style> in <head> so they win the cascade
STYLES = ['src/lab/lab.css', 'src/mobile.css']

# Practice Lab: UMD scripts (also loaded directly by tests/lab) appended just before </body>, in dependency order
LAB_SCRIPTS = ['lexicon', 'srs', 'phoneme', 'speaking', 'listening', 'grammar', 'patterns', 'textvocab', 'prosody', 'profile', 'phonerec', 'ui']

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
    for path in STYLES:
        once(html, '</head>', 'head end')
        css = (ROOT / path).read_text()
        assert '</style' not in css.lower(), path
        html = html.replace('</head>', '<style id="voca-' + pathlib.Path(path).stem + '">\n' + css.strip() + '\n</style>\n</head>', 1)
    for old, new in PATCHES:
        once(html, old, old[:60].replace('\n', ' '))
        html = html.replace(old, new)
    # Practice Lab: tab button, empty section (ui.js fills it), scripts
    once(html, '<button data-tab="progress">Progress</button>', 'tab button')
    html = html.replace('<button data-tab="progress">Progress</button>', '<button data-tab="progress">Progress</button>\n    <button data-tab="lab">Lab</button>')
    once(html, '<section id="tab-progress" class="tab">', 'progress section')
    html = html.replace('<section id="tab-progress" class="tab">', '<section id="tab-lab" class="tab" aria-label="Practice Lab"></section>\n<section id="tab-progress" class="tab">')
    once(html, '</body>', 'body end')
    scripts = ''
    for name in LAB_SCRIPTS:
        code = (ROOT / 'src' / 'lab' / (name + '.js')).read_text()
        assert '</script' not in code.lower(), name
        scripts += '<script id="voca-lab-' + name + '">\n' + code.strip() + '\n</script>\n'
    html = html.replace('</body>', scripts + '</body>', 1)
    return html

if __name__ == '__main__':
    out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '_site'
    out.mkdir(parents=True, exist_ok=True)
    built = build(SRC_HTML.read_text())
    (out / 'index.html').write_text(built)
    sw = SRC_HTML.parent / 'sw.js'
    if sw.exists(): (out / 'sw.js').write_text(sw.read_text())
    print(f'built {out/"index.html"}  ({len(built)//1024} KB, was {SRC_HTML.stat().st_size//1024} KB)')
