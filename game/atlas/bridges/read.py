"""Read selected 2014 historic road attributes for the atlas."""

import osmium as o, json, sys


def collect(pbf):
    box = o.osm.Box(36.5, 46.75, 40.5, 50.25)
    highways = [
        "motorway",
        "trunk",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "residential",
        "track",
        "road",
        "living_street",
    ]
    ways = []
    signs = []
    kinds = {k for t in highways for k in (t, t + "_link")}
    f = (
        o.FileProcessor(pbf, o.osm.NODE | o.osm.WAY)
        .with_locations()
        .with_filter(
            o.filter.KeyFilter(
                "highway",
                "traffic_sign",
                "traffic_sign:forward",
                "traffic_sign:backward",
                "maxspeed",
            )
        )
    )
    for obj in f:
        t = obj.tags
        if (
            t.get("military")
            or t.get("landuse") == "military"
            or any(
                t.get(k) in ("military", "private", "no", "restricted")
                for k in ("access", "motor_vehicle", "motorcar", "vehicle")
            )
        ):
            continue
        if obj.is_node():
            if not obj.location.valid() or not box.contains(obj.location):
                continue
            tags = {
                k: t[k]
                for k in (
                    "highway",
                    "traffic_sign",
                    "traffic_sign:forward",
                    "traffic_sign:backward",
                    "maxspeed",
                    "crossing",
                )
                if k in t
            }
            if t.get("highway") in (
                "crossing",
                "stop",
                "give_way",
                "traffic_sign",
                "speed_limit",
            ) or any(
                k in tags
                for k in (
                    "traffic_sign",
                    "maxspeed",
                    "traffic_sign:forward",
                    "traffic_sign:backward",
                )
            ):
                signs.append(
                    [round(obj.location.lon * 1e5), round(obj.location.lat * 1e5), tags]
                )
        elif (
            obj.is_way()
            and t.get("highway") in kinds
            and len(obj.nodes) > 1
            and t.get("area") != "yes"
        ):
            if not any(
                n.location.valid() and box.contains(n.location) for n in obj.nodes
            ):
                continue
            if not all(n.location.valid() for n in obj.nodes):
                continue
            pts = [(round(n.lon * 1e5), round(n.lat * 1e5)) for n in obj.nodes]
            tags = {
                k: t[k]
                for k in (
                    "highway",
                    "bridge",
                    "layer",
                    "tunnel",
                    "maxspeed",
                    "maxspeed:forward",
                    "maxspeed:backward",
                    "oneway",
                    "traffic_sign",
                )
                if k in t
            }
            ways.append([obj.id, tags, pts])
    print("Roads and sign candidates", len(ways), len(signs))
    return ways, signs


if __name__ == "__main__":
    json.dump(
        collect(sys.argv[1]),
        open(sys.argv[2], "w"),
        ensure_ascii=False,
        separators=(",", ":"),
    )
