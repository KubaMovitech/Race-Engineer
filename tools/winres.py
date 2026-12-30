#!/usr/bin/env python3
"""usage: winres.py <app.rc> <out.syso>   icon and version of the Windows program, without llvm-windres

Reads only what bridge/app.rc uses (one ICON, one VERSIONINFO with a string table and a translation) and writes the same
COFF object that `llvm-windres --target=pe-x86-64 -O coff` writes: .rsrc$01 (directories, with one relocation per
resource) and .rsrc$02 (the data).  `winres.py --check <app.rc> <file.syso>` compares instead of writing."""
import os, re, struct, sys

def resources(rc_path):
    rc = open(rc_path, encoding="utf-8").read()
    ico = open(os.path.join(os.path.dirname(rc_path), re.search(r'ICON\s+"([^"]+)"', rc)[1]), "rb").read()
    n = struct.unpack("<HHH", ico[:6])[2]
    icons, group = [], struct.pack("<HHH", 0, 1, n)
    for i in range(n):
        w, h, colours, _, planes, bits, size, off = struct.unpack("<BBBBHHII", ico[6 + 16 * i:22 + 16 * i])
        icons.append(ico[off:off + size])
        group += struct.pack("<BBBBHHIH", w, h, colours, 0, planes or 1, bits, size, i + 1)
    pad = lambda b: b + b"\0" * (-len(b) % 4)
    def block(key, value=b"", count=0, text=0, children=()):
        body = pad(struct.pack("<HHH", 0, count, text) + (key + "\0").encode("utf-16le")) + value
        for c in children:
            body = pad(body) + c
        return struct.pack("<H", len(body)) + body[2:]
    num = lambda k: struct.unpack("<II", struct.pack("<HHHH", *(lambda v: (v[1], v[0], v[3], v[2]))(
        [int(x) for x in re.search(k + r"\s+(\d+),(\d+),(\d+),(\d+)", rc).groups()])))
    fixed = struct.pack("<13I", 0xFEEF04BD, 0x10000, *num("FILEVERSION"), *num("PRODUCTVERSION"), *[0] * 7)
    strings = [block(k, (v + "\0").encode("utf-16le"), len(v) + 1, 1) for k, v in re.findall(r'VALUE\s+"(\w+)",\s*"([^"]*)"', rc)]
    lang, cp = re.search(r'"Translation",\s*(\w+),\s*(\w+)', rc).groups()
    version = block("VS_VERSION_INFO", fixed, len(fixed), 0, [
        block("StringFileInfo", text=1, children=[block(re.search(r'BLOCK\s+"([0-9A-F]{8})"', rc)[1], text=1, children=strings)]),
        block("VarFileInfo", text=1, children=[block("Translation", struct.pack("<HH", int(lang, 0), int(cp, 0)), 4)])])
    return [(3, icons), (14, [group]), (16, [version])]

def coff(res):
    LANG = 0x409
    flat = [d for _, items in res for d in items]
    head = lambda n: struct.pack("<IIHHHH", 0, 0, 0, 0, 0, n)
    types_at, names_at = 16 + 8 * len(res), 0
    names_at = types_at + sum(16 + 8 * len(items) for _, items in res)
    entry_at = names_at + 24 * len(flat)
    top, types, names, entries, relocs, data, syms = head(len(res)), b"", b"", b"", b"", b"", []
    for t, items in res:
        top += struct.pack("<II", t, 0x80000000 | types_at + len(types))
        types += head(len(items))
        for i, d in enumerate(items):
            k = len(syms)
            types += struct.pack("<II", i + 1, 0x80000000 | names_at + 24 * k)
            names += head(1) + struct.pack("<II", LANG, entry_at + 16 * k)
            relocs += struct.pack("<IIH", entry_at + 16 * k, 5 + k, 3)        # IMAGE_REL_AMD64_ADDR32NB
            entries += struct.pack("<IIII", 0, len(d), 0, 0)
            syms.append(len(data))
            data += d + b"\0" * (-len(d) % 8)
    tree = top + types + names + entries
    raw1 = 20 + 2 * 40
    rel = raw1 + len(tree)
    raw2 = (rel + len(relocs) + 7) // 8 * 8
    FLAGS = 0x40000040                                                       # initialised data, readable
    sym = lambda name, value, sec, aux=0: struct.pack("<8sIhHBB", name, value, sec, 0, 3, aux)
    table = sym(b"@feat.00", 0x11, -1)
    for i, (name, size, nrel) in enumerate(((b".rsrc$01", len(tree), len(flat)), (b".rsrc$02", len(data), 0))):
        table += sym(name, 0, i + 1, 1) + struct.pack("<IHHIHBxxx", size, nrel, 0, 0, 0, 0)
    for k, off in enumerate(syms):
        table += sym(b"$R%06X" % k, off, 2)
    out = struct.pack("<HHIIIHH", 0x8664, 2, 0, raw2 + len(data), len(table) // 18, 0, 0x100)
    out += struct.pack("<8sIIIIIIHHI", b".rsrc$01", 0, 0, len(tree), raw1, rel, 0, len(flat), 0, FLAGS)
    out += struct.pack("<8sIIIIIIHHI", b".rsrc$02", 0, 0, len(data), raw2, 0, 0, 0, 0, FLAGS)
    out += tree + relocs
    return out + b"\0" * (raw2 - len(out)) + data + table + struct.pack("<I", 0)

if __name__ == "__main__":
    a = sys.argv[1:]
    check = a[:1] == ["--check"]
    rc, out = a[1:] if check else a
    b = coff(resources(rc))
    if check:
        old = open(out, "rb").read()
        same = old == b
        print("uguale" if same else f"diverso: {len(old)} e {len(b)} byte, primo byte diverso {next((i for i, (x, y) in enumerate(zip(old, b)) if x != y), min(len(old), len(b)))}")
        sys.exit(not same)
    open(out, "wb").write(b)
