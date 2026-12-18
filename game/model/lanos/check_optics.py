from pathlib import Path
import json,struct
import numpy as np
model=(Path(__file__).resolve().parents[2]/'dist/assets/car.glb').read_bytes()
seen=set()
count=struct.unpack_from('<I',model,12)[0]
spec=json.loads(model[20:20+count])
def position(p):
    data=spec['accessors'][p['attributes']['POSITION']]
    view=spec['bufferViews'][data['bufferView']]
    return np.frombuffer(model,dtype='<f4',count=data['count']*3,offset=count+28+view['byteOffset']).reshape((-1,3))
for mesh in spec['meshes']:
    if mesh['name']!='Saloon':continue
    for p in mesh['primitives']:
        label=spec['materials'][p['material']]['name']
        if label not in ['Trim','Reverse','Backlight','Indicator','Heater trace']:continue
        seen.add(label)
        vs=position(p)
        print(label,len(vs),'z range',vs[:,2].min(),vs[:,2].max())
        if label=='Indicator':assert np.max(vs[:,2])<0
        if label=='Reverse':assert np.min(vs[:,2])>1
        if label=='Backlight':
            print('Width and rise',np.ptp(vs,axis=0))
        if label=='Trim':
            # The central seam consists of six contiguous 49-point ribbons.
            n=0
            for sign in (-1,1):
                for i in np.flatnonzero((vs[:,2]>1.91)&(vs[:,0]*sign>.60)&(abs(vs[:,1]-.860124)<1e-4)):
                    line=vs[i:i+49]
                    if len(line)==49 and abs(line[-1,1]-.666)<.001 and np.all(np.diff(line[:,1])<0):
                        fit=np.polyfit(line[:,1],line[:,0],1)
                        err=np.max(abs(line[:,0]-np.polyval(fit,line[:,1])))*1000
                        assert err<.1,err
                        n+=1
                        print('Seam',sign,'max projected deviation, mm',round(err,4))
            assert n==12,n
assert seen=={'Indicator','Trim','Reverse','Backlight','Heater trace'}
