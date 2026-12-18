"""Read only selected historical civilian roads and junction restrictions."""

from pathlib import Path
import osmium as o, json, sys


def collect(pbf):
    box = o.osm.Box(37.58, 47.91, 38.24, 48.4)
    highways = [
        "motorway",
        "trunk",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "residential",
    ]
    filters = [("highway", k) for t in highways for k in (t, t + "_link")] + [
        ("type", "restriction")
    ]
    ways = []
    rules = []
    for obj in (
        o.FileProcessor(pbf).with_locations().with_filter(o.filter.TagFilter(*filters))
    ):
        t = obj.tags
        if obj.is_relation():
            if t.get("restriction") and any(
                v.type == "n" and v.role == "via" for v in obj.members
            ):
                m = {i.role: i.ref for i in obj.members}
                if all(k in m for k in ("from", "via", "to")):
                    rules.append([m["from"], m["via"], m["to"], t["restriction"]])
            continue
        if (
            not obj.is_way()
            or not t.get("highway")
            or len(obj.nodes) < 2
            or t.get("area") == "yes"
        ):
            continue
        if (
            t.get("military")
            or t.get("landuse") == "military"
            or any(
                t.get(k) in ("military", "private", "no", "restricted")
                for k in ("access", "motor_vehicle", "motorcar", "vehicle")
            )
        ):
            continue
        if not any(n.location.valid() and box.contains(n.location) for n in obj.nodes):
            continue
        if not all(n.location.valid() for n in obj.nodes):
            continue
        pts = [(n.ref, round(n.lon * 1e5), round(n.lat * 1e5)) for n in obj.nodes]
        ways.append(
            [
                obj.id,
                t.get("highway"),
                t.get("ref"),
                t.get("name:ru", t.get("name")),
                t.get(
                    "oneway",
                    (
                        "yes"
                        if t.get("junction") == "roundabout"
                        or t.get("highway") in ("motorway", "motorway_link")
                        else "no"
                    ),
                ),
                pts,
            ]
        )
    ids = {w[0] for w in ways}
    rules = [r for r in rules if r[0] in ids]
    print("Ways and turn rules", len(ways), len(rules))
    return ways, rules


if __name__ == "__main__":
    json.dump(
        collect(sys.argv[1]),
        open(sys.argv[2], "w"),
        ensure_ascii=False,
        separators=(",", ":"),
    )
