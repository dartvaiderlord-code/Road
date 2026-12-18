"""One fixed-width scenic strip for the featured road. No edits to road axes."""
import json,math
from shapely import LineString
source=json.load(open('../dist/assets/mainline.json'))
m=111320
s=m*math.cos(math.radians(48.15))
line=LineString([(x*s,y*m) for x,y in source])
strip=line.buffer(540,quad_segs=5).simplify(70)
coords=[[round(x/s,6),round(y/m,6)]for x,y in list(strip.exterior.coords)[:-1]]
print(len(coords))
json.dump(coords,open('../dist/assets/strip.json','w'),separators=(',',':'))
