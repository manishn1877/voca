#!/usr/bin/env python3
"""Independent structural checks for the APK made by build_apk.py (does NOT run it on Android).
Re-parses classes.dex and AndroidManifest.xml from the finished zip and applies the rules Android's DexFileVerifier and
resource parser enforce (ordering, offsets, checksum, map list, register/index bounds, call arity), plus the JAR signature
(re-computes every digest). Exit code 0 = all checks passed. Usage: python3 tools/verify_apk.py app.apk"""
import base64, hashlib, struct, sys, zipfile, zlib

def uleb(b, o):
    r = s = 0
    while True:
        x = b[o]; o += 1; r |= (x & 0x7f) << s; s += 7
        if not x & 0x80: return r, o

class Fail(Exception): pass
def ok(c, msg):
    if not c: raise Fail(msg)

def check_dex(d):
    ok(d[:8] == b'dex\n035\0', 'magic')
    (csum,) = struct.unpack_from('<I', d, 8); ok(csum == zlib.adler32(d[12:]) & 0xffffffff, 'adler32 checksum'); ok(d[12:32] == hashlib.sha1(d[32:]).digest(), 'sha1 signature')
    h = struct.unpack_from('<IIIIIIIIIIIIIIIIII', d, 32)
    fsize, hsize, endian, _l1, _l2, map_off, ns, so, nt, to, np_, po, nf, fo, nm, mo, nc, co = h
    ds, do = struct.unpack_from('<II', d, 104)
    ok(fsize == len(d) and hsize == 0x70 and endian == 0x12345678 and nf == 0, 'header fields'); ok(so == 0x70 and to == so + 4 * ns and po == to + 4 * nt and mo == po + 12 * np_ and co == mo + 8 * nm and do == co + 32 * nc and ds == len(d) - do, 'section offsets contiguous')
    strs = []
    for i in range(ns):
        (off,) = struct.unpack_from('<I', d, so + 4 * i); n, p = uleb(d, off); e = d.index(b'\0', p); s = d[p:e].decode('ascii'); ok(len(s) == n, f'string {i} utf16 length'); strs.append(s)
    ok(strs == sorted(strs) and len(set(strs)) == ns, 'strings sorted & unique')
    types = [struct.unpack_from('<I', d, to + 4 * i)[0] for i in range(nt)]; ok(all(t < ns for t in types) and types == sorted(set(types)), 'type ids sorted & unique')
    tl = lambda off: [struct.unpack_from('<H', d, off + 4 + 2 * i)[0] for i in range(struct.unpack_from('<I', d, off)[0])] if off else []
    protos = []
    for i in range(np_):
        sh, rt, po2 = struct.unpack_from('<III', d, po + 12 * i); params = tl(po2); ok(po2 % 4 == 0 and rt < nt and all(x < nt for x in params), 'proto refs')
        def f(t): c = strs[types[t]]; return c if c in 'VZI' else 'L'
        ok(strs[sh] == f(rt) + ''.join(f(x) for x in params), f'shorty of proto {i}'); protos.append((rt, tuple(params)))
    ok(protos == sorted(protos), 'protos sorted by return type then params')
    meths = []
    for i in range(nm):
        c, p, n = struct.unpack_from('<HHI', d, mo + 8 * i); ok(c < nt and p < np_ and n < ns, 'method refs'); meths.append((c, n, p))
    ok(meths == sorted(meths) and len(set(meths)) == nm, 'method ids sorted by class,name,proto')
    defs = [struct.unpack_from('<IIIIIIII', d, co + 32 * i) for i in range(nc)]
    ok(len({x[0] for x in defs}) == nc, 'duplicate class'); declared = {}
    LEN = {0x0e: 1, 0x12: 1, 0x0c: 1, 0x1a: 2, 0x22: 2, 0x23: 2, 0x4d: 2, 0x6e: 3, 0x6f: 3, 0x70: 3}
    for (cidx, acc, sup, ifs, src, ann, cdo, sv) in defs:
        ok(cidx < nt and sup < nt and ifs == 0 and ann == 0 and sv == 0 and src == 0xffffffff, 'class_def fields')
        o = cdo; sf, o = uleb(d, o); inf, o = uleb(d, o); dm, o = uleb(d, o); vm, o = uleb(d, o); ok(sf == 0 and inf == 0, 'no fields')
        for count in (dm, vm):
            prev = 0
            for _ in range(count):
                dif, o = uleb(d, o); acc2, o = uleb(d, o); code, o = uleb(d, o); mi = prev + dif; prev = mi; ok(0 < mi or dif >= 0, 'method idx'); ok(mi < nm and meths[mi][0] == cidx, 'method belongs to its class'); declared[mi] = code
                ok(code % 4 == 0 and code != 0, 'code item aligned')
                regs, ins, outs, tries, dbg, isz = struct.unpack_from('<HHHHII', d, code); ok(tries == 0 and dbg == 0 and ins <= regs, 'code header')
                ok(ins == len(protos[meths[mi][2]][1]) + 1, f'ins_size = this + params for {strs[meths[mi][1]]}')
                u = [struct.unpack_from('<H', d, code + 16 + 2 * k)[0] for k in range(isz)]; k = 0; maxout = 0
                while k < isz:
                    w = u[k]; op = w & 0xff; ok(op in LEN, f'opcode {op:#x}'); n = LEN[op]
                    if op in (0x6e, 0x6f, 0x70):
                        cnt = w >> 12; idx = u[k + 1]; ok(idx < nm, 'method idx'); regsl = [u[k + 2] & 15, (u[k + 2] >> 4) & 15, (u[k + 2] >> 8) & 15, (u[k + 2] >> 12) & 15, (w >> 8) & 15][:cnt]
                        pr = protos[meths[idx][2]][1]; ok(cnt == len(pr) + 1, f'invoke arity: {strs[meths[idx][1]]} wants {len(pr) + 1}, got {cnt}'); ok(all(r < regs for r in regsl), 'register in range'); maxout = max(maxout, cnt)
                    elif op in (0x12, 0x0c): ok(((w >> 8) & 15 if op == 0x12 else w >> 8) < regs, 'register in range')
                    elif op == 0x1a: ok(u[k + 1] < ns and (w >> 8) < regs, 'string idx')
                    elif op in (0x22, 0x23): ok(u[k + 1] < nt, 'type idx')
                    k += n
                ok(k == isz, 'instructions end exactly at insns_size'); ok(outs >= maxout, 'outs_size covers the widest call'); ok(u[-1] == 0x000e, 'method ends with return-void')
    ok(len(declared) == 4, 'four methods have bodies')
    # map list
    (cnt,) = struct.unpack_from('<I', d, map_off); ents = [struct.unpack_from('<HHII', d, map_off + 4 + 12 * i) for i in range(cnt)]
    ok([e[3] for e in ents] == sorted(e[3] for e in ents) and ents[0][:1] == (0,) and ents[-1][0] == 0x1000, 'map list ordered, header first, map last')
    return {'strings': ns, 'types': nt, 'protos': np_, 'methods': nm, 'classes': nc, 'classes_defined': [strs[types[x[0]]] for x in defs]}

RES = {0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x0101020c: 'minSdkVersion', 0x01010270: 'targetSdkVersion', 0x01010003: 'name', 0x01010001: 'label', 0x01010280: 'allowBackup', 0x010102d3: 'hardwareAccelerated', 0x01010010: 'exported', 0x0101001f: 'configChanges', 0x0101001d: 'launchMode', 0x0101022b: 'windowSoftInputMode'}
def check_axml(a):
    t, hs, size = struct.unpack_from('<HHI', a, 0); ok(t == 3 and hs == 8 and size == len(a), 'xml header/size')
    o = 8; pool = None; ids = []; tree = []; stack = []
    while o < len(a):
        ct, chs, cs = struct.unpack_from('<HHI', a, o); ok(cs >= chs and o + cs <= len(a) and cs % 4 == 0, f'chunk {ct:#x} size')
        if ct == 1:
            cnt, sty, fl, ss, _ = struct.unpack_from('<IIIII', a, o + 8); ok(fl == 0 and sty == 0, 'utf16 pool'); pool = []
            for i in range(cnt):
                so = struct.unpack_from('<I', a, o + 28 + 4 * i)[0]; p = o + ss + so; n = struct.unpack_from('<H', a, p)[0]; pool.append(a[p + 2:p + 2 + 2 * n].decode('utf-16-le')); ok(a[p + 2 + 2 * n:p + 4 + 2 * n] == b'\0\0', 'string terminator')
        elif ct == 0x0180:
            ids = [struct.unpack_from('<I', a, o + 8 + 4 * i)[0] for i in range((cs - 8) // 4)]; ok(all(pool[i] == RES[x] for i, x in enumerate(ids)), 'resource map matches the first strings')
        elif ct == 0x0102:
            line, cm, ns_, nm_, asz, asz2, na, _i, _c, _s = struct.unpack_from('<IIIIHHHHHH', a, o + 8); ok(cs == 36 + 20 * na and asz == 20 and asz2 == 20, 'element size'); attrs = []; prev = -1
            for i in range(na):
                ans, anm, raw, sz, r0, dt, dat = struct.unpack_from('<IIIHBBI', a, o + 36 + 20 * i); ok(sz == 8 and r0 == 0, 'typed value'); nm = pool[anm]
                rid = next((k for k, v in RES.items() if v == nm), None) if ans != 0xffffffff else None
                if rid is not None: ok(rid > prev, 'attributes sorted by resource id'); prev = rid
                val = pool[dat] if dt == 3 else dat; ok(dt != 3 or raw == dat, 'string raw==data'); attrs.append((nm, val, dt))
            el = (pool[nm_], attrs, []); (stack[-1][2] if stack else tree).append(el); stack.append(el)
        elif ct == 0x0103: stack.pop()
        o += cs
    ok(pool is not None and not stack, 'balanced tree'); return tree

def check_sig(z):
    mf = z.read('META-INF/MANIFEST.MF').decode(); sf = z.read('META-INF/CERT.SF').decode(); b = lambda x: base64.b64encode(hashlib.sha256(x).digest()).decode()
    ok(f'SHA-256-Digest-Manifest: {b(mf.encode())}' in sf, 'manifest digest in .SF')
    secs = {}
    for blk in mf.split('\r\n\r\n')[1:]:
        if blk.strip(): lines = blk.split('\r\n'); secs[lines[0][6:]] = (lines[1][16:], blk + '\r\n\r\n')
    names = [n for n in z.namelist() if not n.startswith('META-INF/')]; ok(set(names) == set(secs), 'manifest lists every file')
    for n in names:
        ok(secs[n][0] == b(z.read(n)), f'digest {n}'); ok(f'Name: {n}\r\nSHA-256-Digest: {b(secs[n][1].encode())}\r\n' in sf, f'.SF section {n}')
    return len(names)

def verify(path):
    z = zipfile.ZipFile(path); ok(z.testzip() is None, 'zip crc'); res = {}
    res['dex'] = check_dex(z.read('classes.dex')); tree = check_axml(z.read('AndroidManifest.xml')); res['files_signed'] = check_sig(z)
    man = tree[0]; at = {k: v for k, v, _ in man[1]}; res['package'] = at['package']; res['versionName'] = at['versionName']
    uses = [e for e in man[2] if e[0] == 'uses-sdk'][0][1]; res['sdk'] = {k: v for k, v, _ in uses}
    res['permissions'] = [dict((k, v) for k, v, _ in e[1])['name'] for e in man[2] if e[0] == 'uses-permission']
    act = [e for e in [x for x in man[2] if x[0] == 'application'][0][2] if e[0] == 'activity'][0]; res['activity'] = dict((k, v) for k, v, _ in act[1])['name']
    ok(res['activity'].replace('.', '/') in ''.join('L' + c[1:] for c in res['dex']['classes_defined']).replace(';', '') or any(res['activity'].replace('.', '/') == c[1:-1] for c in res['dex']['classes_defined']), 'launcher activity class exists in dex')
    ok('assets/index.html' in z.namelist(), 'index.html bundled'); return res

if __name__ == '__main__':
    try: r = verify(sys.argv[1])
    except Fail as e: print('FAIL:', e); sys.exit(1)
    print('OK', r)
