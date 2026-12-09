#!/usr/bin/env python3
"""Builds an installable Android APK of Voca WITHOUT the Android SDK, Gradle or a Java compiler.

Why: the authoring sandbox had none of them. An APK is a signed zip holding a binary manifest, a classes.dex and assets.
This script writes those three things itself:
  * AndroidManifest.xml  - binary XML (AXML) encoder
  * classes.dex          - a tiny hand-assembled Dalvik program: MainActivity creates a WebView (JavaScript + storage on),
                           grants the page microphone access, requests RECORD_AUDIO and loads file:///android_asset/index.html
  * META-INF/*           - JAR (v1) signature with a self-made RSA key
Everything the app does lives in the web page in assets/. Usage:  python3 tools/build_apk.py [site_dir] [out.apk]
Honest status: structure is checked by tools/verify_apk.py (own parser + Java's jarsigner), NOT by running it on a phone.
"""
import base64, datetime, hashlib, pathlib, struct, sys, zipfile, zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PKG = 'io.voca.app'
VERSION_CODE, VERSION_NAME = 3, '1.3.0'
MIN_SDK, TARGET_SDK = 23, 28      # 23: runtime permissions; 28: v1 (JAR) signature is enough, no v2 block needed
LABEL = 'Voca'

# ------------------------------------------------------------------ DEX ----------------------------------------------
def uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7f; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)

ACT, WV, WS, WCC, PR = 'Landroid/app/Activity;', 'Landroid/webkit/WebView;', 'Landroid/webkit/WebSettings;', 'Landroid/webkit/WebChromeClient;', 'Landroid/webkit/PermissionRequest;'
STR, BUN, VIEW, CTX = 'Ljava/lang/String;', 'Landroid/os/Bundle;', 'Landroid/view/View;', 'Landroid/content/Context;'
MAIN, CHROME = 'L' + PKG.replace('.', '/') + '/MainActivity;', 'L' + PKG.replace('.', '/') + '/Chrome;'
SARR = '[' + STR
URL = 'file:///android_asset/index.html'

def shorty(ret, params):
    f = lambda t: t if t in 'VZI' else 'L'
    return f(ret) + ''.join(f(p) for p in params)

def build_dex():
    # ---- the methods we reference: (class, name, return, params)
    M = lambda c, n, r, *p: (c, n, r, tuple(p))
    refs = {
        'act_init': M(ACT, '<init>', 'V'), 'act_onCreate': M(ACT, 'onCreate', 'V', BUN), 'act_rwf': M(ACT, 'requestWindowFeature', 'Z', 'I'),
        'act_scv': M(ACT, 'setContentView', 'V', VIEW), 'act_rp': M(ACT, 'requestPermissions', 'V', SARR, 'I'),
        'wv_init': M(WV, '<init>', 'V', CTX), 'wv_gs': M(WV, 'getSettings', WS), 'wv_swcc': M(WV, 'setWebChromeClient', 'V', WCC), 'wv_load': M(WV, 'loadUrl', 'V', STR),
        'ws_js': M(WS, 'setJavaScriptEnabled', 'V', 'Z'), 'ws_dom': M(WS, 'setDomStorageEnabled', 'V', 'Z'), 'ws_af': M(WS, 'setAllowFileAccess', 'V', 'Z'),
        'ws_aff': M(WS, 'setAllowFileAccessFromFileURLs', 'V', 'Z'), 'ws_auf': M(WS, 'setAllowUniversalAccessFromFileURLs', 'V', 'Z'), 'ws_mp': M(WS, 'setMediaPlaybackRequiresUserGesture', 'V', 'Z'),
        'wcc_init': M(WCC, '<init>', 'V'), 'pr_res': M(PR, 'getResources', SARR), 'pr_grant': M(PR, 'grant', 'V', SARR),
        'main_init': M(MAIN, '<init>', 'V'), 'main_onCreate': M(MAIN, 'onCreate', 'V', BUN),
        'ch_init': M(CHROME, '<init>', 'V'), 'ch_opr': M(CHROME, 'onPermissionRequest', 'V', PR),
    }
    strings_const = {URL, 'android.permission.RECORD_AUDIO'}
    # ---- collect pools
    S, T, Pz = set(strings_const), set(), set()
    for (c, n, r, p) in refs.values():
        S.add(n); T.add(c); T.add(r); T.update(p); S.add(shorty(r, p)); Pz.add((r, p))
    T.update([ACT, WCC, MAIN, CHROME]); S.update(T)
    strings = sorted(S); sidx = {s: i for i, s in enumerate(strings)}
    types = sorted(T, key=lambda t: sidx[t]); tidx = {t: i for i, t in enumerate(types)}
    protos = sorted(Pz, key=lambda rp: (tidx[rp[0]], [tidx[x] for x in rp[1]])); pidx = {rp: i for i, rp in enumerate(protos)}
    meths = sorted(refs.values(), key=lambda m: (tidx[m[0]], sidx[m[1]], pidx[(m[2], m[3])])); midx = {m: i for i, m in enumerate(meths)}
    K = {k: midx[v] for k, v in refs.items()}

    # ---- code
    def i35(op, method, *regs):
        a = list(regs) + [0] * 5
        return [(len(regs) << 12) | (a[4] << 8) | op, method, (a[3] << 12) | (a[2] << 8) | (a[1] << 4) | a[0]]
    c4 = lambda v, lit: [(lit << 12) | (v << 8) | 0x12]
    new_inst = lambda v, t: [(v << 8) | 0x22, tidx[t]]
    cstr = lambda v, s: [(v << 8) | 0x1a, sidx[s]]
    mro = lambda v: [(v << 8) | 0x0c]
    RET = [0x000e]
    onCreate = (i35(0x6f, K['act_onCreate'], 4, 5) + c4(0, 1) + i35(0x6e, K['act_rwf'], 4, 0)
        + new_inst(0, WV) + i35(0x70, K['wv_init'], 0, 4) + i35(0x6e, K['wv_gs'], 0) + mro(1) + c4(2, 1)
        + i35(0x6e, K['ws_js'], 1, 2) + i35(0x6e, K['ws_dom'], 1, 2) + i35(0x6e, K['ws_af'], 1, 2) + i35(0x6e, K['ws_aff'], 1, 2) + i35(0x6e, K['ws_auf'], 1, 2)
        + c4(3, 0) + i35(0x6e, K['ws_mp'], 1, 3)
        + new_inst(3, CHROME) + i35(0x70, K['ch_init'], 3) + i35(0x6e, K['wv_swcc'], 0, 3)
        + i35(0x6e, K['act_scv'], 4, 0) + cstr(1, URL) + i35(0x6e, K['wv_load'], 0, 1)
        + c4(2, 1) + [(2 << 12) | (3 << 8) | 0x23, tidx[SARR]] + cstr(1, 'android.permission.RECORD_AUDIO') + c4(2, 0) + [(1 << 8) | 0x4d, (2 << 8) | 3]
        + c4(2, 1) + i35(0x6e, K['act_rp'], 4, 3, 2) + RET)
    codes = {
        'main_init': (1, 1, 1, i35(0x70, K['act_init'], 0) + RET),
        'main_onCreate': (6, 2, 3, onCreate),
        'ch_init': (1, 1, 1, i35(0x70, K['wcc_init'], 0) + RET),
        'ch_opr': (4, 2, 2, i35(0x6e, K['pr_res'], 3) + mro(0) + i35(0x6e, K['pr_grant'], 3, 0) + RET),    # grant what the page asks for (mic)
    }

    # ---- layout
    HDR = 0x70
    off_str = HDR; off_typ = off_str + 4 * len(strings); off_pro = off_typ + 4 * len(types)
    off_met = off_pro + 12 * len(protos); off_cls = off_met + 8 * len(meths); data0 = off_cls + 32 * 2
    data = bytearray(); pos = lambda: data0 + len(data)
    def align(n):
        while pos() % n: data.append(0)
    # type lists
    align(4); tl_off = {}; tl_start = pos()
    for (r, p) in protos:
        if p:
            align(4); tl_off[(r, p)] = pos(); data += struct.pack('<I', len(p)) + b''.join(struct.pack('<H', tidx[x]) for x in p)
    tl_size = len(tl_off)
    # code items
    align(4); code_start = pos(); code_off = {}
    for k, (regs, ins, outs, insns) in codes.items():
        align(4); code_off[k] = pos()
        data += struct.pack('<HHHHII', regs, ins, outs, 0, 0, len(insns)) + b''.join(struct.pack('<H', w) for w in insns)
    # class data
    cd_start = pos(); cdata = {}
    def class_data(direct, virtual):
        b = uleb(0) + uleb(0) + uleb(len(direct)) + uleb(len(virtual)); prev = 0
        for (mi, acc, co) in direct: b += uleb(mi - prev) + uleb(acc) + uleb(co); prev = mi
        prev = 0
        for (mi, acc, co) in virtual: b += uleb(mi - prev) + uleb(acc) + uleb(co); prev = mi
        return b
    CTOR = 0x10001
    cdata[MAIN] = (pos(), class_data([(K['main_init'], CTOR, code_off['main_init'])], [(K['main_onCreate'], 1, code_off['main_onCreate'])])); data += cdata[MAIN][1]
    cdata[CHROME] = (pos(), class_data([(K['ch_init'], CTOR, code_off['ch_init'])], [(K['ch_opr'], 1, code_off['ch_opr'])])); data += cdata[CHROME][1]
    # string data
    sd_start = pos(); sd_off = []
    for s in strings:
        sd_off.append(pos()); data += uleb(len(s)) + s.encode('ascii') + b'\0'
    align(4); map_off = pos()
    entries = [(0x0, 1, 0), (0x1, len(strings), off_str), (0x2, len(types), off_typ), (0x3, len(protos), off_pro), (0x5, len(meths), off_met), (0x6, 2, off_cls)]
    if tl_size: entries.append((0x1001, tl_size, tl_start))
    entries += [(0x2001, len(codes), code_start), (0x2000, 2, cd_start), (0x2002, len(strings), sd_start), (0x1000, 1, map_off)]
    data += struct.pack('<I', len(entries)) + b''.join(struct.pack('<HHII', t, 0, n, o) for t, n, o in entries)
    file_size = data0 + len(data)

    # ---- tables
    out = bytearray(HDR)
    out += b''.join(struct.pack('<I', o) for o in sd_off)
    out += b''.join(struct.pack('<I', sidx[t]) for t in types)
    for (r, p) in protos: out += struct.pack('<III', sidx[shorty(r, p)], tidx[r], tl_off.get((r, p), 0))
    for (c, n, r, p) in meths: out += struct.pack('<HHI', tidx[c], pidx[(r, p)], sidx[n])
    classes = sorted([(MAIN, ACT), (CHROME, WCC)], key=lambda x: tidx[x[0]])
    for c, sup in classes: out += struct.pack('<IIIIIIII', tidx[c], 1, tidx[sup], 0, 0xffffffff, 0, cdata[c][0], 0)
    assert len(out) == data0, (len(out), data0)
    out += data; assert len(out) == file_size
    # ---- header
    struct.pack_into('<8s', out, 0, b'dex\n035\0')
    struct.pack_into('<IIIIIIIIIIIIIIIIII', out, 32, file_size, HDR, 0x12345678, 0, 0, map_off,
                     len(strings), off_str, len(types), off_typ, len(protos), off_pro, 0, 0, len(meths), off_met, 2, off_cls)
    struct.pack_into('<II', out, 104, file_size - data0, data0)
    out[12:32] = hashlib.sha1(bytes(out[32:])).digest()
    struct.pack_into('<I', out, 8, zlib.adler32(bytes(out[12:])) & 0xffffffff)
    return bytes(out)

# ------------------------------------------------------------------ AXML ---------------------------------------------
NS = 'http://schemas.android.com/apk/res/android'
RID = {'versionCode': 0x0101021b, 'versionName': 0x0101021c, 'minSdkVersion': 0x0101020c, 'targetSdkVersion': 0x01010270, 'name': 0x01010003, 'label': 0x01010001,
       'allowBackup': 0x01010280, 'hardwareAccelerated': 0x010102d3, 'exported': 0x01010010, 'configChanges': 0x0101001f, 'launchMode': 0x0101001d, 'windowSoftInputMode': 0x0101022b}
T_STR, T_DEC, T_HEX, T_BOOL = 3, 0x10, 0x11, 0x12

def build_axml():
    A = lambda n, v, t=T_STR: ('android', n, v, t)
    tree = ('manifest', [A('versionCode', VERSION_CODE, T_DEC), A('versionName', VERSION_NAME), (None, 'package', PKG, T_STR)], [
        ('uses-sdk', [A('minSdkVersion', MIN_SDK, T_DEC), A('targetSdkVersion', TARGET_SDK, T_DEC)], []),
        ('uses-permission', [A('name', 'android.permission.RECORD_AUDIO')], []),
        ('uses-permission', [A('name', 'android.permission.MODIFY_AUDIO_SETTINGS')], []),
        ('uses-permission', [A('name', 'android.permission.INTERNET')], []),
        ('application', [A('label', LABEL), A('allowBackup', True, T_BOOL), A('hardwareAccelerated', True, T_BOOL)], [
            ('activity', [A('name', PKG + '.MainActivity'), A('label', LABEL), A('exported', True, T_BOOL), A('configChanges', 0xFB0, T_HEX), A('launchMode', 1, T_DEC), A('windowSoftInputMode', 0x10, T_HEX)], [
                ('intent-filter', [], [('action', [A('name', 'android.intent.action.MAIN')], []), ('category', [A('name', 'android.intent.category.LAUNCHER')], [])])])])])
    # strings: attribute names that have resource ids FIRST (their order = resource map order), then the rest
    id_names = sorted(RID, key=lambda n: RID[n]); pool = list(id_names)
    def add(s):
        if s not in pool: pool.append(s)
        return pool.index(s)
    add('android'); add(NS)
    def walk(n):
        add(n[0])
        for (ns, an, v, t) in n[1]:
            add(an)
            if t == T_STR: add(v)
        for c in n[2]: walk(c)
    walk(tree)
    u16 = lambda s: struct.pack('<H', len(s)) + s.encode('utf-16-le') + b'\0\0'
    sblob = [u16(s) for s in pool]; offs = []; cur = 0
    for b in sblob: offs.append(cur); cur += len(b)
    sdata = b''.join(sblob); sdata += b'\0' * (-len(sdata) % 4)
    sp_size = 28 + 4 * len(pool) + len(sdata)
    sp = struct.pack('<HHIIIIII', 1, 28, sp_size, len(pool), 0, 0, 28 + 4 * len(pool), 0) + b''.join(struct.pack('<I', o) for o in offs) + sdata
    rm = struct.pack('<HHI', 0x0180, 8, 8 + 4 * len(id_names)) + b''.join(struct.pack('<I', RID[n]) for n in id_names)
    body = bytearray(); P = lambda s: pool.index(s)
    body += struct.pack('<HHIIIII', 0x0100, 16, 24, 1, 0xffffffff, P('android'), P(NS))
    def emit(n):
        attrs = sorted(n[1], key=lambda a: (RID.get(a[1], 0xffffffff) if a[0] else 0xffffffff, a[1]))
        size = 36 + 20 * len(attrs)
        body.extend(struct.pack('<HHIIIIIHHHHHH', 0x0102, 16, size, 1, 0xffffffff, 0xffffffff, P(n[0]), 20, 20, len(attrs), 0, 0, 0))
        for (ns, an, v, t) in attrs:
            if t == T_STR: raw, data = P(v), P(v)
            elif t == T_BOOL: raw, data = 0xffffffff, 0xffffffff if v else 0
            else: raw, data = 0xffffffff, v
            body.extend(struct.pack('<IIIHBBI', P(NS) if ns else 0xffffffff, P(an), raw, 8, 0, t, data))
        for c in n[2]: emit(c)
        body.extend(struct.pack('<HHIIIII', 0x0103, 16, 24, 1, 0xffffffff, 0xffffffff, P(n[0])))
    emit(tree)
    body += struct.pack('<HHIIIII', 0x0101, 16, 24, 1, 0xffffffff, P('android'), P(NS))
    total = 8 + len(sp) + len(rm) + len(body)
    return struct.pack('<HHI', 0x0003, 8, total) + sp + rm + bytes(body)

# ------------------------------------------------------------------ signing (JAR / v1) -------------------------------
def make_key(key_dir):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    kp, cp = key_dir / 'voca-debug.key.pem', key_dir / 'voca-debug.cert.pem'
    if kp.exists() and cp.exists():
        return serialization.load_pem_private_key(kp.read_bytes(), None), x509.load_pem_x509_certificate(cp.read_bytes())
    key = rsa.generate_private_key(65537, 2048); name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Voca personal debug key')])
    now = datetime.datetime(2026, 1, 1, tzinfo=datetime.timezone.utc)
    cert = x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now).not_valid_after(now + datetime.timedelta(days=36500)).sign(key, hashes.SHA256())
    key_dir.mkdir(parents=True, exist_ok=True)
    kp.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())); cp.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    return key, cert

def sign_v1(entries, key, cert):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.serialization import pkcs7
    b64 = lambda b: base64.b64encode(b).decode()
    sha = lambda b: hashlib.sha256(b).digest()
    mf = 'Manifest-Version: 1.0\r\nCreated-By: voca build_apk.py\r\n\r\n'; sections = {}
    for name, data in entries.items():
        sec = f'Name: {name}\r\nSHA-256-Digest: {b64(sha(data))}\r\n\r\n'; assert len(f'Name: {name}') <= 70, name; sections[name] = sec; mf += sec
    sf = f'Signature-Version: 1.0\r\nCreated-By: voca build_apk.py\r\nSHA-256-Digest-Manifest: {b64(sha(mf.encode()))}\r\n\r\n'
    for name, sec in sections.items(): sf += f'Name: {name}\r\nSHA-256-Digest: {b64(sha(sec.encode()))}\r\n\r\n'
    opts = [pkcs7.PKCS7Options.DetachedSignature, pkcs7.PKCS7Options.NoCapabilities]
    rsa_blob = pkcs7.PKCS7SignatureBuilder().set_data(sf.encode()).add_signer(cert, key, hashes.SHA256()).sign(serialization.Encoding.DER, opts)
    return mf.encode(), sf.encode(), rsa_blob

# ------------------------------------------------------------------ main ---------------------------------------------
def build(site_dir, out_apk, key_dir=None):
    site_dir, out_apk = pathlib.Path(site_dir), pathlib.Path(out_apk)
    entries = {'AndroidManifest.xml': build_axml(), 'classes.dex': build_dex()}
    for f in sorted(site_dir.rglob('*')):
        if f.is_file(): entries['assets/' + f.relative_to(site_dir).as_posix()] = f.read_bytes()
    key, cert = make_key(pathlib.Path(key_dir or ROOT / 'mobile' / 'keystore'))
    mf, sf, sig = sign_v1(entries, key, cert)
    out_apk.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_apk, 'w', zipfile.ZIP_DEFLATED) as z:
        def put(n, d):
            zi = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); zi.compress_type = zipfile.ZIP_DEFLATED; zi.external_attr = 0o644 << 16; z.writestr(zi, d)
        put('META-INF/MANIFEST.MF', mf); put('META-INF/CERT.SF', sf); put('META-INF/CERT.RSA', sig)
        for n, d in entries.items(): put(n, d)
    return out_apk

if __name__ == '__main__':
    site = sys.argv[1] if len(sys.argv) > 1 else ROOT / '_site'
    out = sys.argv[2] if len(sys.argv) > 2 else ROOT / 'dist-apk' / 'voca.apk'
    p = build(site, out); print(f'built {p} ({p.stat().st_size // 1024} KB)  package={PKG} version={VERSION_NAME}')
