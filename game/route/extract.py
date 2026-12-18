import osmium as o,json
box=o.osm.Box(37.15,48.15,37.95,48.95)
f=o.FileProcessor('hist.osm.pbf',o.osm.NODE|o.osm.WAY).with_locations().with_filter(o.filter.TagFilter(('highway','primary'),('highway','secondary'),('highway','tertiary'),('highway','unclassified'),('highway','residential'),('highway','track'),('place','village'),('place','hamlet'),('place','town'),('place','city')))
roads=[]; places=[]
for obj in f:
 if obj.is_node():
  if obj.location.valid() and box.contains(obj.location): places.append((obj.location.lon,obj.location.lat,obj.tags.get('name:ru',obj.tags.get('name'))))
 elif obj.is_way() and len(obj.nodes)>1 and obj.nodes[0].location.valid() and box.contains(obj.nodes[0].location) and obj.tags.get('highway') and obj.tags.get('access','yes') not in ('private','no'):
  if all(n.location.valid() for n in obj.nodes):
   roads.append([obj.id,obj.tags.get('highway'),obj.tags.get('surface'),obj.tags.get('ref'),[(n.ref,n.lon,n.lat) for n in obj.nodes]])
json.dump((places,roads),open('roads.json','w'))
print(len(places),len(roads))
