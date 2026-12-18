"""Public passenger stops in the same historical OSM extract as the road graph."""
import sys,osmium as o,json
points=[]
box=o.osm.Box(36.5,46.75,40.5,50.25)
for n in o.FileProcessor(sys.argv[1],o.osm.NODE).with_filter(o.filter.TagFilter(('highway','bus_stop'))):
 if not n.location.valid() or not box.contains(n.location):continue
 if 'military' in n.tags or n.tags.get('access') in ('private','no','military','restricted') or n.tags.get('shelter')=='no':continue
 points.append([round(n.location.lon,6),round(n.location.lat,6)])
print(len(points))
with open(sys.argv[2],'w') as f:json.dump(points,f,separators=(',',':'))
