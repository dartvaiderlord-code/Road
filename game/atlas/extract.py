"""Extract historical road linework and populated place labels in 2014 Ukraine."""
import osmium as o,json
box=o.osm.Box(36.5,46.75,40.5,50.25)
ranks=dict(city=0,town=1,village=3,hamlet=3)
kind={0:['motorway','trunk','primary'],1:['secondary','tertiary'],2:['residential','living_street','unclassified','road'],3:['track']}
types={k:i for i,arr in kind.items() for t in arr for k in (t,t+'_link')}
filters=[('highway',k) for k in types]+[('place',k) for k in ranks]
f=o.FileProcessor('../hist.osm.pbf',o.osm.NODE|o.osm.WAY).with_locations().with_filter(o.filter.TagFilter(*filters))
roads=[]; places=[]
for obj in f:
 t=obj.tags
 if t.get('military') or t.get('access','yes') in ('private','no','military','restricted') or t.get('landuse')=='military' or t.get('motor_vehicle','yes') in ('no','private','military') or t.get('motorcar','yes') in ('no','private') or t.get('vehicle','yes') in ('no','private'):continue
 if obj.is_node():
  if obj.location.valid() and box.contains(obj.location) and t.get('place') in ranks and t.get('name'):
   try:
    pop=int(t.get('population','').replace(' ',''))
   except ValueError:pop=0
   rank=ranks[t['place']]
   if pop>=90000:rank=0
   elif pop>=12000:rank=min(1,rank)
   elif pop>=2500 or t.get('place:UA') in ('селище міського типу','смт') or t.get('place:RU') in ('посёлок городского типа','пгт'):rank=min(2,rank)
   places.append([round(obj.location.lon,5),round(obj.location.lat,5),t.get('name:ru'),rank,t['name'],pop])
 elif obj.is_way() and len(obj.nodes)>1 and t.get('highway') in types and t.get('area')!='yes' and obj.nodes[0].location.valid():
  if not any(n.location.valid() and box.contains(n.location) for n in obj.nodes):continue
  if all(n.location.valid() for n in obj.nodes):
   typ=types[t['highway']]
   if t.get('surface') in ('dirt','earth','ground','unpaved','mud','grass','gravel','sand','fine_gravel','compacted') and typ>0:typ=3
   elif t.get('surface') in ('asphalt','paved','concrete') and typ==3:typ=2
   roads.append([typ,[(round(n.lon*100000),round(n.lat*100000)) for n in obj.nodes]])
json.dump((places,roads),open('lines.json','w'),separators=(',',':'),ensure_ascii=False)
print(len(places),len(roads),sum(len(p) for t,p in roads))
