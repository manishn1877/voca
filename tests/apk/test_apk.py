"""APK builder tests:  python3 tests/apk/test_apk.py   (builds _site first if missing)
Positive: the built APK passes every structural check. Negative: corrupting a byte/table makes the verifier FAIL (so it is not vacuous)."""
import io, pathlib, struct, subprocess, sys, tempfile, unittest, zipfile, zlib, hashlib
ROOT = pathlib.Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'tools'))
import build_apk, verify_apk

class ApkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        site = cls.tmp / 'site'; site.mkdir(); (site / 'index.html').write_text('<!doctype html><title>t</title>'); (site / 'sw.js').write_text('//')
        cls.apk = build_apk.build(site, cls.tmp / 't.apk', cls.tmp / 'keys'); cls.dex = build_apk.build_dex(); cls.axml = build_apk.build_axml()
    def test_valid_apk_passes_all_checks(self):
        r = verify_apk.verify(self.apk); self.assertEqual(r['package'], 'io.voca.app'); self.assertIn('android.permission.RECORD_AUDIO', r['permissions']); self.assertEqual(r['sdk']['minSdkVersion'], 23)
    def test_build_is_deterministic_for_dex_and_manifest(self):
        self.assertEqual(self.dex, build_apk.build_dex()); self.assertEqual(self.axml, build_apk.build_axml())
    def fix(self, d):  # recompute checksum + sha1 after a deliberate corruption so only the structural rule can catch it
        d = bytearray(d); d[12:32] = hashlib.sha1(bytes(d[32:])).digest(); struct.pack_into('<I', d, 8, zlib.adler32(bytes(d[12:])) & 0xffffffff); return bytes(d)
    def test_bad_checksum_detected(self):
        d = bytearray(self.dex); d[200] ^= 1; with_ = bytes(d)
        with self.assertRaises(verify_apk.Fail): verify_apk.check_dex(with_)
    def test_unsorted_strings_detected(self):
        d = bytearray(self.dex); so = 0x70; a, b = struct.unpack_from('<II', d, so); struct.pack_into('<II', d, so, b, a)
        with self.assertRaises(verify_apk.Fail): verify_apk.check_dex(self.fix(d))
    def test_wrong_call_arity_detected(self):
        d = bytearray(self.dex); i = d.index(bytes([0x6f, 0x20]))      # first invoke-super with 2 registers -> claim 3
        d[i + 1] = 0x30
        with self.assertRaises(verify_apk.Fail): verify_apk.check_dex(self.fix(d))
    def test_register_out_of_range_detected(self):
        d = bytearray(self.dex); i = d.index(bytes([0x6f, 0x20])); d[i + 4] = 0x9f   # register v15 in a 6-register method
        with self.assertRaises(verify_apk.Fail): verify_apk.check_dex(self.fix(d))
    def test_truncated_manifest_detected(self):
        with self.assertRaises(Exception): verify_apk.check_axml(self.axml[:-8])
    def test_tampered_asset_breaks_signature(self):
        out = io.BytesIO()
        with zipfile.ZipFile(self.apk) as zi, zipfile.ZipFile(out, 'w') as zo:
            for n in zi.namelist(): zo.writestr(n, b'<tampered>' if n == 'assets/index.html' else zi.read(n))
        p = self.tmp / 'bad.apk'; p.write_bytes(out.getvalue())
        with self.assertRaises(verify_apk.Fail): verify_apk.verify(p)
    def test_java_jarsigner_accepts_signature(self):
        r = subprocess.run(['java', '-m', 'jdk.jartool/sun.security.tools.jarsigner.Main', '-verify', str(self.apk)], capture_output=True, text=True)
        if r.returncode != 0 and 'Could not find' in r.stderr: self.skipTest('jarsigner module not available')
        self.assertIn('jar verified', r.stdout)

if __name__ == '__main__': unittest.main(verbosity=1)
