"""Local build only. Read the approved Taco Bell history and known clean archive.

No game archive is opened for writing. Only the model manifest and patches are
needed at runtime. The original-byte fixtures are strictly for local tests.
"""
from __future__ import annotations

import collections
import hashlib
import json
import struct
import zipfile
from pathlib import Path

BUILD = Path(__file__).resolve().parent
GAME = BUILD.parent.parent
HISTORY = GAME / 'TOOL-Wardrobe'
ARCHIVES = {"levels.rpf": 76155065056, "data.rpf": 481544304, "packs.rpf": 4798213264}
EDITIONS = ["TacoBellStandalone", "TacoBellPurple", "TacoBellStaff", "TacoBellLayers",
            "TacoBellBlack", "TacoBellWindows"]
PATCH_DIRS = {
    "Taco Bomb black uniforms": "Black",
    "Taco Bell Caps": "Caps",
    "Taco Bell Cap Layers": "Caps",
    "Taco Bell Exterior": "Taco Bell",
    "Taco Bell Interior": "Taco Bell",
    "Taco Bell Lights": "Purple",
    "Taco Bell Windows": "Bell",
    "Taco Bell Window Type": "Bell",
    "Taco Bell Road Sign": "Bell",
    "Taco Bell Marquees": "Bell",
    "TacoBell-Sign": "Model",
    "TacoBell-DriveThru": "Model",
    "TacoBell-Night": "Model",
    "TacoBell-Booths": "Model",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, what):
    if not ok:
        raise ValueError(what)


def xor(a, b):
    require(len(a) == len(b), "Bad XOR lengths")
    return (int.from_bytes(a, "little") ^ int.from_bytes(b, "little")).to_bytes(len(a), "little")


def read_at(f, position, length):
    f.seek(position)
    b = f.read(length)
    require(len(b) == length, f"Short read at {position}")
    return b


def original_offsets(path):
    # Read only the requested bytes from the local uncompressed backup.
    offsets = {}
    with zipfile.ZipFile(path) as archive, path.open("rb") as f:
        for name, expected in ARCHIVES.items():
            entry = archive.getinfo(path.stem + "/" + name)
            require(entry.compress_type == zipfile.ZIP_STORED and
                    entry.file_size == expected == entry.compress_size, name)
            h = read_at(f, entry.header_offset, 30)
            require(h[:4] == b"PK\x03\x04", "Invalid local header")
            n, m = struct.unpack_from("<HH", h, 26)
            require(read_at(f, entry.header_offset + 30, n) == entry.filename.encode(), name)
            offsets[name] = entry.header_offset + 30 + n + m
    return offsets


def main():
    backup = GAME.parent / (GAME.name + ".zip")
    offsets = original_offsets(backup)
    states = collections.defaultdict(dict)
    edges = collections.defaultdict(list)
    hashes = {}
    edition_hashes = {}

    def load(path):
        raw = path.read_bytes()
        hashes[path.parent.name] = digest(raw)
        return json.loads(raw.decode("utf-8-sig"))

    def register(k, data, expected):
        require(len(data) == k[2] and digest(data) == expected.lower(),
                f"Unexpected bytes for {k} and {expected}")
        states[k][expected.lower()] = data

    def key(s, e):
        name = s["archive"]
        offset, size = e["offset"], e["length"]
        require(s["size"] == ARCHIVES[name] and 0 <= offset and size > 0 and
                offset + size <= s["size"], name)
        return name, offset, size

    with backup.open("rb") as raw:
        def source(k):
            name, offset, size = k
            return read_at(raw, offsets[name] + offset, size)

        for edition in [*EDITIONS, "CapInk"]:
            root = HISTORY / edition
            edition_hashes[edition] = {}
            for s in load(root / "models.json"):
                delta = (root / s["delta"]).read_bytes()
                require(digest(delta) == s["sha"].lower(), s["delta"])
                cursor = 0
                for e in s["entries"]:
                    k = key(s, e)
                    # The stand-alone ink update is a patch on the two-layer
                    # cap, while the six complete releases start from stock.
                    if edition == "CapInk" and k[0] == "packs.rpf":
                        before = states[k][e["originalHash"].lower()]
                    else:
                        before = source(k)
                    register(k, before, e["originalHash"])
                    replacement = xor(before, delta[cursor:cursor + k[2]])
                    cursor += k[2]
                    register(k, replacement, e["installedHash"])
                    edges[k].append((digest(before), digest(replacement), edition))
                    edition_hashes[edition][f"{k[0]}.{k[1]}"] = digest(replacement)
                require(cursor == len(delta), f"Unexpected trailing bytes in {s['delta']}")
        require(hashes["TacoBellWindows"] ==
                "ee5fd69747fbf534353b6c7dd1250062226338dfaa8d8bb1856b748b0c2e025d",
                "Unexpected Windows manifest")

        for package, target in PATCH_DIRS.items():
            root = (GAME if target == "Model" else HISTORY) / package
            s = load(root / "Ranges.json")
            for e in s["entries"]:
                k = key(s, e)
                old = (root / "Original" / e["file"]).read_bytes()
                new = (root / target / e["file"]).read_bytes()
                register(k, old, e["originalHash"])
                register(k, new, e["installedHash"])
                edges[k].append((digest(old), digest(new), package))

        root = GAME / "TacoBell-BackPrint"
        k = ("data.rpf", 451068224, 7169)
        old, new = ((root / n).read_bytes() for n in ("TacoBomb.zlib", "Artwork.zlib"))
        register(k, old, "4b7ec6e0f485d4bd6650b1ca057e9dc6246f6064320d21aa5d27ffb56d1fe935")
        register(k, new, "58f797709b38505db36c97f1bbf0d3e14a73fbec4b65c7f5c80c3c6f7156c3a4")
        edges[k].append((digest(old), digest(new), "TacoBell-BackPrint"))
        for name, size in ARCHIVES.items():
            require((GAME / name).stat().st_size == size, name)
        guard = ("levels.rpf", 67793276944, 1016)
        with (GAME / guard[0]).open("rb") as f:
            require(digest(source(guard)) == digest(read_at(f, *guard[1:])) ==
                    "5e2cd38dc131cc9ba59925d7d8de2b42e5896187d992dacb557328ca5aea0d4c",
                    "Unexpected fountain header")

        records, files, fixtures = [], {}, {}
        last_end = collections.defaultdict(int)
        for k, versions in sorted(states.items()):
            name, offset, length = k
            require(offset >= last_end[name], f"Overlapping edits {k}")
            last_end[name] = offset + length
            stock = source(k)
            with (GAME / name).open("rb") as f:
                live = read_at(f, offset, length)
            initial, final = digest(stock), digest(live)
            # Require the graph to have exactly one starting point and one final
            # release. All intermediate versions must connect to both ends.
            starts = {a for a, b, tag in edges[k]}
            ends = {b for a, b, tag in edges[k]}
            require(starts - ends == {initial} and ends - starts == {final}, f"Unverified final {k}")
            for start, reverse in ((initial, False), (final, True)):
                seen = {start}
                for _ in versions:
                    for a, b, tag in edges[k]:
                        if reverse:
                            a, b = b, a
                        if a in seen:
                            seen.add(b)
                require(seen == set(versions), f"Unconnected history {k}")
            fixtures[f"{name}.{offset}.bin"] = stock

            def encode(h, label):
                delta = xor(versions[h], live)
                leaf = f"{name}.{offset}.{label}.delta"
                require(leaf not in files, leaf)
                require(xor(versions[h], delta) == live and xor(live, delta) == versions[h], leaf)
                files[leaf] = delta
                return {"delta": leaf, "deltaSha256": digest(delta)}

            entry = {"archive": name, "offset": offset, "length": length,
                     "archiveSize": ARCHIVES[name], "originalHash": initial,
                     "installedHash": final, **encode(initial, "base"), "legacy": []}
            for h in sorted(set(versions) - {initial, final}):
                entry["legacy"].append({"hash": h, **encode(h, h[:12])})
            records.append(entry)

    require(len(records) == 53 and sum(r["length"] for r in records) == 16262960,
            "Unexpected model count or size")
    for subdir, outputs in (("fixtures", fixtures), ("patches", files)):
        folder = BUILD / subdir
        folder.mkdir(exist_ok=True)
        for leaf, data in outputs.items():
            target = folder / leaf
            if not target.exists():
                with target.open("xb") as f:
                    f.write(data)
            require(target.read_bytes() == data, str(target))
        require({p.name for p in folder.iterdir()} == set(outputs), f"Unexpected files in {folder}")
    for filename, data in [("evidence.json", {"manifestHashes": hashes, "editions": edition_hashes,
                                              "paths": {f"{k[0]}.{k[1]}": rows for k, rows in edges.items()}}),
                           ("models.json", records)]:
        content = (json.dumps(data, indent=2) + "\n").encode()
        path = BUILD / filename
        if not path.exists():
            with path.open("xb") as f:
                f.write(content)
        require(path.read_bytes() == content, str(path))
    print("Verified", len(records), "distinct regions,", len(files) - len(records), "legacy variants.")
    print("Archive counts", dict(collections.Counter(r["archive"] for r in records)))
    print("Model manifest", digest((BUILD / "models.json").read_bytes()))


if __name__ == "__main__":
    main()
