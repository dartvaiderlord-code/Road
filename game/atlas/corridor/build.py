"""Generate and validate the historical game example exclusively against the packaged atlas."""

from collections import defaultdict, Counter
from pathlib import Path
from itertools import pairwise
from heapq import heappush, heappop
import json, sys, struct, math


def atlas_edges(path):
    data = Path(path).read_bytes()
    edges = {}
    pos = 0
    while pos < len(data):
        kind, n = struct.unpack_from("<BH", data, pos)
        pos += 3
        pts = [struct.unpack_from("<II", data, pos + 8 * i) for i in range(n)]
        pos += 8 * n
        if kind >= 3:
            continue
        for a, b in pairwise(pts):
            if 3758000 < a[0] < 3824000 and 4791000 < a[1] < 4840000:
                edges[a, b] = edges[b, a] = kind
    return edges


def dist(a, b):
    # Local WGS84 radii of curvature
    p = math.radians((a[1] + b[1]) / 2e5)
    c = math.cos(p)
    w = 1 - 0.00669437999014 * math.sin(p) ** 2
    return 1.11319490793 * math.hypot(
        (a[0] - b[0]) * c / math.sqrt(w), (a[1] - b[1]) * 0.99330562001 / w**1.5
    )


def heading(a, b):
    return math.atan2((b[0] - a[0]) * 0.67, b[1] - a[1])


def angle(a, b, c):
    return abs(math.remainder(heading(a, b) - heading(b, c), math.tau))


def graph(ways, edges):
    pts = {}
    links = defaultdict(list)
    info = {}
    for wid, typ, ref, name, one, nodes in ways:
        info[wid] = (typ, ref, name, one)
        for n, x, y in nodes:
            pts[n] = x, y
        for (a, _, _), (b, _, _) in pairwise(nodes):
            p, q = pts[a], pts[b]
            if (p, q) not in edges:
                continue
            if one not in ("-1", "reverse"):
                links[a].append((b, wid))
            if one not in ("yes", "true", "1"):
                links[b].append((a, wid))
    return pts, links, info


def legal(wid, via, nxt, rules):
    for target, k in rules[wid, via]:
        if k.startswith("only_") and nxt != target:
            return False
        if (
            k.startswith("no_")
            and nxt == target
            and not (k == "no_u_turn" and target == wid)
        ):
            return False
    return True


def route(start, end, ways, rules, atlas):
    pts, links, info = graph(ways, atlas)
    limits = defaultdict(list)
    for fr, node, to, k in rules:
        limits[fr, node].append((to, k))
    rank = {
        "motorway": 1.0,
        "trunk": 1.0,
        "primary": 1.06,
        "secondary": 1.35,
        "tertiary": 1.65,
        "unclassified": 2.8,
        "residential": 3.8,
    }
    todo = [(0, (None, start, None))]
    pred = {todo[0][1]: None}
    best = {todo[0][1]: 0}
    while todo:
        cost, key = heappop(todo)
        if cost > best[key]:
            continue
        a, b, w = key
        if b == end:
            break
        for c, v in links[b]:
            if c == a or not legal(w, b, v, limits):
                continue
            t = info[v][0].split("_")[0]
            turn = angle(pts[a], pts[b], pts[c]) if a else 0
            if turn > 2.65:
                continue
            add = (
                dist(pts[b], pts[c]) * rank[t]
                + (max(0, turn - 0.35) ** 2) * 50
                + (350 if turn > 1.0 and dist(pts[b], pts[c]) < 10 else 0)
            )
            nxt = (b, c, v)
            if cost + add < best.get(nxt, math.inf):
                best[nxt] = cost + add
                pred[nxt] = key
                heappush(todo, (cost + add, nxt))
    else:
        raise ValueError("no path")
    seq = []
    while key:
        a, b, w = key
        seq.append((b, w))
        key = pred[key]
    seq.reverse()
    path = [pts[n] for n, w in seq]
    assert len(set(path)) == len(path)
    assert all((p, q) in atlas for p, q in pairwise(path))
    for (a, _), (b, w) in pairwise(seq):
        assert (b, w) in links[a]
    for i in range(1, len(seq) - 1):
        b, w = seq[i]
        c, v = seq[i + 1]
        assert legal(w, b, v, limits)
    stats = Counter()
    for a, b in pairwise(path):
        stats[atlas[a, b]] += dist(a, b)
    print(
        "length", round(sum(stats.values())), "m", "classes", stats, "points", len(path)
    )
    return path, seq


if __name__ == "__main__":
    ways, rules = json.loads(Path(sys.argv[1]).read_text())
    atlas = atlas_edges(sys.argv[2])
    path, seq = route(816248047, 634125311, ways, rules, atlas)
    out = Path("mainline.json")
    out.write_text(
        json.dumps([[x / 1e5, y / 1e5] for x, y in path], separators=(",", ":")) + "\n"
    )
    data = [tuple(round(n * 1e5) for n in p) for p in json.loads(out.read_text())]
    assert path == data and all(atlas[a, b] in (0, 1) for a, b in pairwise(data))
    turns = [math.degrees(angle(*data[i - 1 : i + 2])) for i in range(1, len(data) - 1)]
    assert max(turns) < 100
    print(
        "Turns over 45°:", [(i + 1, round(a, 1)) for i, a in enumerate(turns) if a > 45]
    )
    print(
        "Longest atlas segment, m:",
        round(max(dist(p, q) for p, q in pairwise(data)), 1),
    )
