"""Generate an offline driving-game prop layer from historical public road data."""

from pathlib import Path
from collections import Counter, defaultdict
from itertools import pairwise
import struct, json, sys, math


def atlas(path):
    raw = Path(path).read_bytes()
    edges = set()
    coords = set()
    pos = 0
    while pos < len(raw):
        k, count = struct.unpack_from("<BH", raw, pos)
        pos += 3
        pts = [struct.unpack_from("<II", raw, pos + i * 8) for i in range(count)]
        pos += 8 * count
        coords.update(pts)
        edges.update((min(a, b), max(a, b)) for a, b in pairwise(pts))
    return coords, edges


def key(a, b):
    return min(a, b), max(a, b)


def degrees(p):
    return [p[0] / 1e5, p[1] / 1e5]


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 0.744, (a[1] - b[1]) * 1.112)


def parts(p, edges):
    line = []
    for a, b in pairwise(p):
        if a == b:
            continue
        if key(a, b) not in edges:
            if line:
                yield line
            line = []
            continue
        if not line:
            line.append(a)
        line.append(b)
    if line:
        yield line


def extract(ways, nodes, coords, edges):
    from shapely import STRtree, LineString

    allroads = []
    deck = []
    positive = []
    speeds = []
    kinds = Counter()
    for wid, t, p in ways:
        points = [tuple(q) for q in p]
        for pts in parts(points, edges):
            layer = int(t.get("layer", 0))
            allroads.append((pts, layer))
            kind = t.get("bridge")
            if kind in ("yes", "viaduct", "aqueduct"):
                deck.append(pts)
                kinds[kind] += 1
            elif (
                layer > 0
                and kind is None
                and not t.get("tunnel")
                and sum(dist(a, b) for a, b in pairwise(pts)) <= 200
            ):
                positive.append((pts, layer))
            speed = t.get("maxspeed", "")
            if speed.isdigit() and 10 <= int(speed) <= 130:
                if t.get("oneway") == "-1":
                    pts = pts[::-1]
                speeds.append((pts, "speed" + speed))
    roads = [LineString(p) for p, z in allroads]
    tree = STRtree(roads)
    ends = {p for d in deck for p in (d[0], d[-1])}
    for pts, z in positive:
        g = LineString(pts)
        if pts[0] in ends and pts[-1] in ends:
            deck.append(pts)
            kinds["connecting ramp"] += 1
        elif any(
            allroads[i][1] < z and not set(pts).intersection(allroads[i][0])
            for i in tree.query(g, predicate="crosses")
        ):
            deck.append(pts)
            kinds["layer crossing"] += 1
    signs = set()
    for x, y, t in nodes:
        if (x, y) not in coords:
            continue
        k = {"crossing": "cross", "give_way": "yield", "stop": "stop"}.get(
            t.get("highway")
        )
        if k:
            signs.add((x, y, k))
        speed = t.get("maxspeed", "")
        if speed.isdigit() and 5 <= int(speed) <= 130:
            signs.add((x, y, "speed" + speed))
    print("OSM nodes", Counter(k for x, y, k in signs))
    # A speed-zone boundary is an inferred sign location. Keep only the start
    # of a connected run and suppress near-duplicates across carriageways.
    incoming = {(pts[-1], k) for pts, k in speeds}
    for pts, k in speeds:
        p = pts[0]
        if (p, k) in incoming:
            continue
        if any(k == s and dist((x, y), p) < 100 for x, y, s in signs):
            continue
        signs.add((*p, k))
    print("Signs including reconstructed limits", Counter(k for x, y, k in signs))
    print("Bridges", len(deck), kinds)
    return {
        "bridges": [[degrees(p) for p in line] for line in deck],
        "signs": [[x / 1e5, y / 1e5, k] for x, y, k in sorted(signs)],
    }


def packed(p):
    return tuple(round(x * 1e5) for x in p[:2])


def check(file, coords, edges, main):
    result = json.loads(Path(file).read_text())
    bridges = [[packed(p) for p in line] for line in result["bridges"]]
    covered = {key(a, b) for line in bridges for a, b in pairwise(line)}
    assert covered <= edges and all(len(line) >= 2 for line in bridges)
    assert all(packed(s) in coords for s in result["signs"])
    print("Verified bridge edges", len(covered), "sign anchors", len(result["signs"]))
    if main:
        path = [packed(p) for p in json.loads(Path(main).read_text())]
        included = [
            i for i, (a, b) in enumerate(pairwise(path)) if key(a, b) in covered
        ]
        print("Example covered edge indices", included)
        print(
            "Example signs",
            Counter(k for x, y, k in result["signs"] if packed((x, y)) in path),
        )
        assert 207 in included and 192 not in included


if __name__ == "__main__":
    ways, nodes = json.loads(Path(sys.argv[1]).read_text())
    coords, edges = atlas(sys.argv[2])
    result = extract(ways, nodes, coords, edges)
    out = Path("furniture.json")
    out.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    check(out, coords, edges, sys.argv[3] if len(sys.argv) > 3 else None)
