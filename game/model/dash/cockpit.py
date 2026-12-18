"""Generate an original Daewoo Lanos T100 interior and instrument graphics. +Y up, -Z forward, metres.
Requires Python 3, NumPy, Pillow and DejaVu Sans Condensed typefaces.
Use Blender 4.x to compute ambient occlusion, or DASH_SKIP_AO=1 for previews.
Source photographs are listed in cockpit.md and not used as textures.
"""
from pathlib import Path
from math import *
from collections import defaultdict
import io, struct, json, os
import sys, subprocess, tempfile
import numpy as np
if '--bake-visibility' in sys.argv:
    # Batch BVH pass inside Blender. Opposite cosine-weighted rays let us bake
    # either winding of two-sided upholstery. The rays end within the cabin.
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    path=sys.argv[-1]
    src=np.load(path+'/raw.npz')
    vertices=src['v'];normals=src['n'];triangles=src['f']
    bvh=BVHTree.FromPolygons(vertices.tolist(),triangles.tolist(),all_triangles=True)
    count=int(os.getenv('DASH_RAYS','32'))
    if not 1<=count<=1024:raise ValueError("DASH_RAYS must be between 1 and 1024")
    rays=[]
    for i in range(count):
        r=sqrt((i+.5)/count)
        theta=i*2.39996323
        rays.append(Vector((cos(theta)*r,sin(theta)*r,sqrt(1-r*r))))
    visibility=np.empty(len(vertices))
    originAxis=Vector((0,0,1))
    for k,(v,n) in enumerate(zip(vertices,normals)):
        z=Vector(n);p=Vector(v)
        frame=originAxis.rotation_difference(z)
        dirs=[frame@r for r in rays]
        plus,minus=p+z*.0007,p-z*.0007
        openA=openB=0.
        for r in dirs:
            for a,start,dir in ((1,plus,r),(-1,minus,-r)):
                d=bvh.ray_cast(start,dir,.16)[3]
                if d is not None:
                    # A horizon-distance falloff preserves indirect light on
                    # the large top surface while darkening joins and recesses.
                    attenuation=1/(1+(d/.047)**2)
                    if a==1:openA+=attenuation
                    else:openB+=attenuation
        visibility[k]=1-min(openA,openB)/count
    for _ in range(2):
        weighted=np.zeros_like(visibility);weights=np.zeros_like(visibility)
        for corner in range(3):
            i,j=triangles[:,corner],triangles[:,(corner+1)%3]
            w=1/(1+np.linalg.norm(vertices[i]-vertices[j],axis=1)*80)
            np.add.at(weighted,i,visibility[j]*w)
            np.add.at(weighted,j,visibility[i]*w)
            np.add.at(weights,i,w);np.add.at(weights,j,w)
        visibility=.66*visibility+.34*weighted/np.maximum(weights,1e-10)
    np.save(path+'/ao.npy',visibility)
    print('Visibility',len(visibility),'samples')
    sys.exit(0)

from PIL import Image,ImageDraw,ImageFont
V=lambda *args:np.array(args,float)
X,Y,Z=np.eye(3);O=V(0,0,0)
def unit(v):return v/max(np.linalg.norm(v),1e-10)
def rgb(code):return np.array([int(code[i:i+2],16)/255 for i in [0,2,4]])**2.2
mats=[];images=[];textureTypes={}
def material(name,color,rough=.63,metal=.01,grain=None,art=None,emit=None):
    entry={'name':name,'pbrMetallicRoughness':{'baseColorFactor':[*rgb(color),1.],'metallicFactor':metal,'roughnessFactor':rough},'doubleSided':True}
    if grain:
        textureTypes[len(mats)]=grain
        offset=3 if name in ['SteeringFoam','MouldedRim','Bellows','HornRubber','ControlGrip'] else 0
        entry['normalTexture']={'index':offset,'scale':grain[1]}
        entry['pbrMetallicRoughness']['metallicRoughnessTexture']={'index':offset+2}
        entry['pbrMetallicRoughness']['baseColorTexture']={'index':offset+1}
    if art:
        tex={'index':len(images)}
        entry['pbrMetallicRoughness']['baseColorTexture']=tex
        if emit:entry.update(emissiveFactor=list(rgb(emit)),emissiveTexture=tex)
        textureTypes[len(mats)]=None
        images.append(art)
    elif emit:entry['emissiveFactor']=list(rgb(emit))
    mats.append(entry)
    return len(mats)-1
# Two independent periodic relief fields for the pebble-grain dash and the
# moulded polyurethane wheel. Tiny rubbed high points lower roughness.
rng=np.random.default_rng(1289)
N=512
def smooth(a,t=1):
    for _ in range(t):
        a=(a+np.roll(a,1,1)+np.roll(a,-1,1))/3
        a=(a+np.roll(a,1,0)+np.roll(a,-1,0))/3
    return a
def noise(n,k=N):
    y,x=np.mgrid[:k,:k]*n/k
    u,v=x.astype(int),y.astype(int)
    seeds=rng.uniform(-.45,.45,(n,n,2))
    distances=[]
    for j in [-1,0,1]:
        for i in [-1,0,1]:
            jitter=seeds[(v+j)%n,(u+i)%n]
            distances.append(np.hypot(u+i+.5+jitter[:,:,0]-x,v+j+.5+jitter[:,:,1]-y))
    first,second=np.sort(distances,axis=0)[:2]
    return np.tanh((second-first)*6)
def surfaceMarks():
    # Mould scuffs, dust, and discontinuous hairline scratches.
    img=Image.new('L',(N,N));pen=ImageDraw.Draw(img)
    for i in range(63):
        x,y=rng.uniform(0,N,2)
        r=rng.uniform(1,13)
        a,b=rng.uniform(0,tau),rng.uniform(-1.5,1.5)
        v=int(rng.uniform(7,152))
        pen.line([(x+t*r*cos(a+.17*b*t),y+t*r*sin(a+.17*b*t)) for t in np.linspace(-1.,1.,9)],v)
    for i in range(712):
        x,y=rng.uniform(0,N,2)
        pen.point((x,y),int(rng.uniform(10,133)))
    return np.array(img,dtype=float)/255
def grainmaps(urethane):
    micro=rng.normal(size=(N,N))
    stain=smooth(micro,19)*11
    rub=np.clip(stain*.36,0,1)
    scratches=surfaceMarks()
    if urethane:
        relief=noise(63)*.59+noise(37)*.43+micro*.061+smooth(micro,2)*.21
        diffuse=229+relief*16+stain*2.7
        rough=205-relief*24+stain*10+micro*4-15*rub
    else:
        relief=noise(72)*.67+noise(44)*.35+micro*.067+smooth(micro,2)*.32
        diffuse=227+relief*16+stain*2.1
        rough=224-relief*18+stain*9+micro*7-13*rub
    relief=relief*(1-rub*.22)-scratches*.84
    diffuse+=scratches*66
    rough+=scratches*84
    normal=np.stack([np.roll(relief,1,1)-np.roll(relief,-1,1),np.roll(relief,-1,0)-np.roll(relief,1,0),np.ones_like(relief)],2)
    normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    images.append(Image.fromarray(np.uint8(127.5+normal*127.5)))
    images.append(Image.fromarray(np.uint8(np.clip(diffuse,142,255))).convert('RGB'))
    white=np.ones_like(relief)*255
    images.append(Image.fromarray(np.uint8(np.clip(np.stack([white,rough,white],2),0,255))))
grainmaps(False);grainmaps(True)
dash=material('GrainedABS','737579',.897,.013,(.166,.35))
pad=material('MouldedRim','59595a',.803,.018,(.126,.41))
satin=material('Fascia','45464b',.815,.018,(.131,.219))
wheel=material('SteeringFoam','505051',.746,.013,(.104,.356))
black=material('Shadow','0e0e10',.92)
soft=material('Bellows','212124',.701,.02,(.12,.234))
trim=material('Switchgear','303134',.69,.019,(.127,.142))
blade=material('VentABS','424347',.681,.018,(.109,.104))
metal=material('BrightTrim','ced1cd',.29,.83)
dark=material('DarkPlating','53565b',.399,.62)
silver=material('WhiteMark','cdcfc7',.51,.02)
back=material('NeedleWhite','fffcec',.44,.02,emit='ddf6f1')
orange=material('AmberBulb','ffa561',.38,emit='ea6524')
red=material('SwitchRed','ed6344',.43,.04,emit='8b3014')
thread=material('Thread','807569',.84,.01)
column=material('Shroud','313235',.907,.015,(.105,.18))
acrylic=material('ClusterLens','738297',.225,.133)
mats[acrylic]['pbrMetallicRoughness']['baseColorFactor'][3]=.094
mats[acrylic]['alphaMode']='BLEND'
ivoryEdge=material('SoftenedEdges','868684',.599,.143,(.137,.085))
matte=material('ControlGrip','262628',.616,.02,(.108,.239))
graphite=material('HornRubber','424344',.86,.015,(.115,.473))
inlay=material('InsetScript','212121',.469,.19)
gloss=material('PianoBlack','15161a',.266,.105)
aqua=material('GreenLED','6faf92',.318,.067,emit='6fd591')
# Mesh assembly. Extrusions use curved contours with variable bevel width.
geometry=defaultdict(lambda:defaultdict(lambda:[[],[],[]]))
pivots={'Cockpit':O};node='Cockpit'
def group(name='Cockpit',pivot=O):
    global node
    node=name;pivots[name]=pivot
def geom(a,p,f,uv=None):
    v,t,u=geometry[node][a]
    t.extend(np.asarray(f)+len(v));v.extend(np.asarray(p)-pivots[node])
    if uv is not None:u.extend(uv)
def grid(a,p,loop=False):
    p=np.asarray(p); h,w,_=p.shape
    f=[]
    for i in range(h-1):
        for j in range(w if loop else w-1):
            k=i*w+j;l=i*w+(j+1)%w; f.extend([(k,l,l+w),(k,l+w,k+w)])
    geom(a,p.reshape((-1,3)),f)
def face(m,p):
    p=np.array(p)
    geom(m,[p.mean(0),*p],[(0,j+1,(j+1)%len(p)+1) for j in range(len(p))])
def basis(axis):
    n=unit(axis)
    u=unit(np.cross(n,Z if abs(n[2])<.95 else Y))
    return u,np.cross(n,u)
def rev(a,center,axis,pr,N=32,cap=False):
    center=np.asarray(center);axis=unit(axis);u,v=basis(axis)
    ang=np.arange(N)*tau/N
    circ=np.outer(np.cos(ang),u)+np.outer(np.sin(ang),v)
    p=[center+axis*d+r*circ for d,r in pr]
    grid(a,p,True)
    if cap:face(a,p[0][::-1]);face(a,p[-1])
def cyl(a,p,q,r,N=12,cap=True):
    p,q=np.asarray(p),np.asarray(q)
    rev(a,p,q-p,[(0,r),(np.linalg.norm(q-p),r)],N,cap)
def line(a,points,r=.006,n=6):
    for p,q in zip(points,points[1:]):cyl(a,p,q,r,n,False)
def border(data,steps=6,closed=True):
    # centripetal-like Catmull-Rom interpolation
    d=np.array(data);out=[]
    for i in range(len(d)-(not closed)):
        a,b,c,e=[d[x%len(d) if closed else max(0,min(x,len(d)-1))] for x in range(i-1,i+3)]
        for t in np.arange(steps)/steps:out.append(b+.5*t*((c-a)+t*((2*a-5*b+4*c-e)+t*(-a+3*b-3*c+e))))
    if not closed:out.append(d[-1])
    return np.array(out)
def inset(a,xy,z,rings,cap=True,ax=(X,Y,Z)):
    p,q,t=ax;xy=np.array(xy);origin=xy.mean(0)
    pts=[]
    for dz,k in rings:
        local=(xy-origin)*k+origin
        pts.append(z+t*dz+local[:,:1]*p+local[:,1:]*q)
    grid(a,pts,True)
    if cap:face(a,pts[-1])
def box(a,c,wd,r=.007,axes=(X,Y,Z),bevel=.002,n=4):
    # Form a rounded-rectangle face normal to local Z and roll its lip.
    w,h,d=np.array(wd)/2
    r=min(r,h*.98,w*.98);b=min(bevel,d*.94,r*.95);x,y,z=axes
    pts=[]
    for k,j in [(-d,0),(d-b,0),(d-b*.28,b*.29),(d,b)] if b>.00005 else [(-d,0),(d,0)]:
        rr=r-j
        pts.append([c+x*(sx*(w-r)+rr*cos(th))+y*(sy*(h-r)+rr*sin(th))+z*k for sx,sy,an in [(1,-1,-1),(1,1,0),(-1,1,1),(-1,-1,2)] for th in np.linspace(an*pi/2,(an+1)*pi/2,n)])
    grid(a,pts,True);face(a,pts[-1]);face(a,pts[0][::-1])
def card(a,c,w,h,axes=(X,Y,Z)):
    x,y,_=axes;u=x*(w/2);v=y*(h/2)
    geom(a,[c-u-v,c+u-v,c+u+v,c-u+v],[(0,1,2),(0,2,3)],[[0,1],[1,1],[1,0],[0,0]])
def disc(a,c,r,axes=(X,Y,Z),n=44):
    x,y,_=axes;uv=[[cos(th),sin(th)] for th in np.arange(n)*tau/n]
    geom(a,[c]+[c+x*u*r+y*v*r for u,v in uv],[(0,j+1,(j+1)%n+1) for j in range(n)],[[.5,.5]]+[[.5+.5*u,.5-.5*v] for u,v in uv])
facefont=os.getenv('LANOS_FONT','/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed')
def typography(img):
    a=ImageDraw.Draw(img)
    def write(x,y,t,z=22,color='#efeedd',b=False):
        a.text((x,y),t,font=ImageFont.truetype(facefont+('-Bold' if b else '')+'.ttf',int(z)),fill=color,anchor='mm')
    return a,write
def dial(degrees,x,y,r):return (x+r*cos(radians(degrees)),y-r*sin(radians(degrees)))
# Optional three-circle Daewoo instrument pack with paired water/fuel gauges.
img=Image.new('RGB',(1740,590),'#292a2b');a,write=typography(img)
ink='#e7e9dd';warm='#dd6548'
for xx,yy,rr in [(870,293,276),(336,335,225),(1404,335,225)]:
    a.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),'#1c1e20','#0f1114',6)
    a.arc((xx-rr+9,yy-rr+9,xx+rr-9,yy+rr-9),194,350,'#212326',4)
for xx,yy,rr,count in [(870,293,276,22),(1404,335,225,16)]:
    if xx>1000:
        # Redline on the right, fine radial silk-screen lines on the stripe.
        for theta in np.arange(-33.5,10,.5):
            a.line((dial(theta,xx,yy,rr-8),dial(theta,xx,yy,rr-30)),warm if theta%1==0 else '#b34732',4)
    for j in range(count+1):
        theta=207-j*240/count
        key=j%2==0
        a.line((dial(theta,xx,yy,rr-9),dial(theta,xx,yy,rr-(36 if key else 25))),ink,8 if key else 5)
        if key:
            val=j*10 if count==22 else j//2
            write(*dial(theta,xx,yy,rr-67),str(val),43 if count==22 else 42,ink)
for y,t in [(206,'057218'),(378,'3574')]:
    wid=len(t)*34
    a.rounded_rectangle((870-wid/2-5,y-22,870+wid/2+5,y+22),3,'#08090a',outline='#3a3b3e',width=3)
write(870,488,'km/h',33,ink,True);write(1404,465,'x1000r/min',28,ink,True)
for xx,angles,letters in [(265,[227,204,182,156,135],'CH'),(403,[313,336,360,382,407],'EF')]:
    for j,theta in enumerate(angles):
        if (xx==265 and j==4) or (xx==403 and j==0):
            a.line((dial(theta+4,xx,335,151),dial(theta+4,xx,335,118)),warm,13)
        a.line((dial(theta,xx,335,149),dial(theta,xx,335,118)),ink,8 if j in [0,4] else 4)
        if j in [0,4]:write(*dial(theta,xx,335,95),letters[j//4],31,ink)
a.line((255,423,255,460),ink,7)
a.ellipse((248,445,262,456),ink)
for y in [423,431,439]:a.line((255,y,264,y),ink,3)
for y in [461,469]:
    a.line([(x,y+3*sin((x-255)*.318)) for x in range(230,280)],ink,3)
a.rectangle((381,429,413,469),ink)
a.rectangle((388,436,406,447),'#1c2123')
a.line(((414,450),(420,449),(420,464),(428,464),(429,437),(422,430)),ink,4)
# Rounded triangular light windows, as on a T100 SX.
window=border([(423,45),(466,27),(572,17),(613,24),(624,50),(603,99),(568,157),(542,171),(512,162),(435,101),(418,73)],5)
for s in [-1,1]:
    p=window.copy()
    if s==1:p[:,0]=1740-p[:,0]
    a.polygon([tuple(pt) for pt in p],fill='#101216',outline='#080a0b',width=5)
    xx=870+316*s
    a.polygon([(xx-28*s,108),(xx-2*s,108),(xx-2*s,98),(xx+24*s,114),(xx-2*s,131),(xx-2*s,120),(xx-28*s,120)],fill='#17342c')
for xx,co in [(479,'#7bdfb0'),(558,'#24312f'),(1183,'#24312f'),(1263,'#24312f')]:
    a.arc((xx-6,48,xx+22,75),-90,90,co,5)
    a.line([(xx+6,48),(xx+2,74)],co,4)
    for y in [51,60,69]:a.line([(xx-20,y+3),(xx-1,y)],co,3)
    a.line([(xx-13,48),(xx-10,58),(xx-15,68),(xx-11,75)],co,3)
ghost='#37332d'
for xx,txt in [(54,'AIR'),(1650,'ABS')]:
    a.rounded_rectangle((xx-36,350,xx+36,391),8,'#111414')
    write(xx,369,txt,24,ghost,True)
for xx in [52,1658]:
    a.ellipse((xx-19,418,xx+19,456),None,ghost,3)
    write(xx,437,'!',27,ghost,True)
    a.rectangle((xx-26,487,xx+26,514),None,ghost,3)
    write(xx-11,501,'+',17,ghost);write(xx+11,501,'–',17,ghost)
    a.line([(xx-17,484),(xx-10,484)],ghost,4)
    a.line([(xx+10,484),(xx+17,484)],ghost,4)
cluster=material('GaugeLighting','ffffff',.729,art=img,emit='b4c3b9')
# Dashboard shell, outer lip and asymmetrical passenger tray.
upper=[(-.745,.796),(-.715,.857),(-.665,.886),(-.584,.921),(-.534,.959),(-.453,.988),(-.37,.996),(-.248,.988),(-.146,.969),(-.02,.939),(.085,.901),(.14,.873),(.21,.85),(.36,.837),(.55,.849),(.676,.86),(.719,.849),(.745,.796)]
profile=border(upper,13,False)
def top(x):return np.interp(x,profile[:,0],profile[:,1])
def cowl(x):return -1.139+.17*(abs(x)/.745)**2
def front(x):return -.45-.075*(abs(x)/.745)**1.68-.094*exp(-((x-.407)/.211)**4)
def depression(x):return .059*exp(-((x-.387)/.218)**4)
shell=[]
for x,h in profile:
    f=front(x);z=cowl(x);base=.836+.015*(x/.74)**2
    peak=max(h,.863);k=depression(x);prev=peak*.28+base*.72
    levels=[(base-.035,z),(base,z+.008),(base+.012,z+.045),(base+.016,z+.088),(prev,z+.143),(.88*prev+.12*peak,z+.185),(prev-k*.81,z+.228),(prev-k,z+.278),(.5*(prev+peak)-k*.81,z+.33),(.21*prev+.79*peak-k*.38,z+.38),(peak-.01,f-.105),(peak-.006,f-.062),(peak-.009,f-.035),(h-.015,f-.009),(h-.029,f+.001),(h-.042,f-.006),(h-.056,f-.03)]
    shell.append([V(x,y,d) for y,d in levels])
# Smooth roll around the top impact pad, keeping the cowl patch indices fixed.
for i,section in enumerate(shell):
    shell[i]=section[:9]+list(border(section[9:],8,False))
grid(dash,shell)
deck=np.asarray(shell)
# Main dash understructure (recessed to leave the visor open).
shell=[]
for x,h in profile:
    f=front(x)
    hollow=.213*np.clip(min((x+.583)/.018,(-.136-x)/.018),0,1)
    levels=[(h-.02,f-.042-hollow),(h-.043,f-.013-hollow),(h-.062,f-.019-hollow),(.727,f-.007-hollow),(.696,f-.005-hollow*.34),(.68,f-.012),(.654,f-.003),(.625,f-.015),(.581,f-.041),(.523,f-.068),(.482,f-.12),(.45,f-.19),(.438,-.934),(.326,-.988),(.325,-1.09)]
    shell.append([V(x,y,d) for y,d in levels])
grid(dash,shell)
for panel in (shell[0],shell[-1]):face(dash,panel)
# Project slots and moulding lines onto the triangulated upper dashboard.
# dest is the relative position between its curved longitudinal sections.
def topPoint(x,dest,rise=0.):
    a=np.clip(np.searchsorted(profile[:,0],x)-1,0,len(profile)-2)
    b=int(dest);t=dest-b
    start,bottom,opposite,end=deck[a,b],deck[a+1,b],deck[a+1,b+1],deck[a,b+1]
    u=(x-start[0])/(bottom[0]-start[0])
    mid=opposite-start
    if u>t:return start+mid*t+(bottom-start)*(u-t)+Y*rise
    return start+mid*u+(end-start)*(t-u)+Y*rise
def strip(mat,x0,x1,data,segments):
    return grid(mat,[[topPoint(x,q,d) for q,d in data] for x in np.linspace(x0,x1,segments)])
strip(column,-.695,.695,[(4.535,.0005),(4.568,.00055)],84)
for s in [-1,1]:
    strip(satin,.07*s,.659*s,[(2.54,.0002),(2.58,.0011),(3.38,.0011),(3.42,.0003)],42)
    for x in np.linspace(.086,.64,26):
        for d in (2.67,3.019):
            strip(black,(x-.0096)*s,(x+.0096)*s,[(d,.00148),(d+.18,.00148)],3)
            # Sunken slot, bent rear lip and raked edges of the demister.
            strip(blade,(x-.0096)*s,(x+.0096)*s,[(d+.112,.00167),(d+.167,.0028),(d+.19,.00275),(d+.207,.00118)],5)
            for k in (-1,1):
                u=(x+k*.0096)*s
                strip(satin,u-.00076,u+.00076,[(d,.00168),(d+.12,.00243),(d+.19,.00231)],3)
    # Quarter-light demister near the A-pillar.
    strip(satin,.617*s,.679*s,[(5.52,.0004),(5.6,.0019),(6.88,.0019),(6.93,.0004)],8)
    for d in np.arange(5.72,6.85,.244):
        strip(black,.624*s,.672*s,[(d,.0025),(d+.114,.0025)],5)
# A ribbed rubber mat follows the shallow tray on the passenger side.
strip(soft,.257,.518,[(6.33,.0008),(6.37,.002),(7.81,.002),(7.85,.0008)],29)
for a in np.linspace(.264,.51,22):
    strip(column,a-.0018,a+.0018,[(6.479,.0024),(6.53,.0029),(7.65,.0029),(7.7,.0024)],2)
# Glovebox and lock.
box(dash,V(.407,.583,-.613),(.444,.226,.173),.045,bevel=.028)
box(black,V(.407,.586,-.547),(.401,.182,.056),.037,bevel=.009)
box(pad,V(.407,.587,-.541),(.395,.175,.057),.035,bevel=.011)
box(black,V(.404,.626,-.508),(.079,.045,.011),.008)
box(satin,V(.404,.633,-.501),(.069,.026,.008),.006)
# Recessed lock, rolled release handle, pivots, seal and travel stops.
for k in [-1,1]:
    rev(dark,V(.404+.033*k,.633,-.501),X*k,[(0,.006),(.002,.0056),(.003,.004)],24,True)
    box(column,V(.407+k*.173,.507,-.51),(.027,.005,.006),.002,n=6)
box(blade,V(.404,.625,-.497),(.064,.008,.004),.003,bevel=.00185,n=8)
for i in range(11):
    box(trim,V(.404+(i-5)*.0031,.624,-.4948),(.00112,.004,.00091),.00046,n=3)
p=V(.407,.586,-.511)
rev(black,p,Z,[(0,.011),(.0006,.01041),(.00073,.009)],56,True)
rev(dark,p,Z,[(.00074,.009),(.0016,.00884),(.0022,.0081),(.0023,.0075)],56,True)
box(black,p+Z*.00254,(.0018,.011,.0006),.00073)
# Cluster position and dashboard visor, top curves follow actual Lanos combined layout.
gauges=V(-.36,.836,-.605)
gUp=unit(V(0,1,-.28));gAxis=np.cross(X,gUp);ga=(X,gUp,gAxis)
def gp(u,v,d=0):return gauges+X*(u-870)*.000221+gUp*(295-v)*.000221+gAxis*d
box(black,gauges-gAxis*.013,(.412,.196,.025),.041,ga)
card(cluster,gauges,.38454,.13039,ga)
for xx,yy,rr in [(870,293,276),(336,335,225),(1404,335,225)]:
    p=gp(xx,yy);r=rr*.000221
    rev(trim,p,gAxis,[(.0001,r),(.002,r+.0008),(.0027,r),(.0027,r-.0009),(.0001,r-.001)],72)
# Built-up seals at the dial seats, light cups, odometer recesses and stops.
for s in [-1,1]:
    p=window.copy()
    if s==1:p[:,0]=1740-p[:,0]
    origin=p.mean(0)
    grid(column,[[gp(*v,z) for v in (p-origin)*fac+origin] for z,fac in [(.00006,1.043),(.0011,1.021),(.00137,1),(.0006,.982),(.0001,.975)]],True)
    p=gp(870+s*234,555,.0017)
    rev(trim,p,gAxis,[(-.0014,.0028),(.0002,.0027),(.0004,.002)],16,True)
for y,num in [(206,6),(378,4)]:
    r=border([(-num*17,-21),(num*17,-21),(num*17+2,-20),(num*17+2,20),(num*17,21),(-num*17,21),(-num*17-2,20),(-num*17-2,-20)],1)
    grid(black,[[gp(870+xx*k,y+yy*k,z) for xx,yy in r] for z,k in [(.0001,1.058),(.00072,1.024),(.00045,.993),(.0001,.953)]],True)
# Ten individually curved odometer rollers. The two vertical strips on
# the atlas are identical except for the reversed tenths window.
img=Image.new('RGB',(256,1600),'#0f1213');a,write=typography(img)
a.rectangle((128,0,255,1599),'#d8dccd')
for j in range(10):
    for k in (0,1):
        write(64+128*k,80+160*j,str(j),130,'#171a1a' if k else ink,True)
drums=material('Odometer','ffffff',.74,art=img,emit='a6ad9e')
for y,digits in [(206,'057218'),(378,'3574')]:
    for j,digit in enumerate(digits):
        x=870+(j-(len(digits)-1)/2)*34
        idx=int(y==378 and j==3)
        coords=[];uv=[];tri=[]
        for n in range(17):
            t=n/16
            q=(t-.5)*.59
            for sign in (-1,1):
                coords.append(gp(x+15.2*sign,y+64*sin(q),.00133-.0141*(1-cos(q))))
                uv.append([.5*idx+.25+sign*.233,(int(digit)+.5+.93*(t-.5))*.1])
            if n:
                a0=n*2
                tri.extend([(a0-2,a0-1,a0),(a0,a0-1,a0+1)])
        geom(drums,coords,tri,uv)
        for k in (-1,1):
            box(trim,gp(x+16.2*k,y,.00074),(.00039,.00884,.0009),.00016,ga,n=3)
    for k in (-1,1):
        box(column,gp(870,y+k*19.7,.00116),(.00756*len(digits),.00072,.00078),.00035,ga,n=5)
for xx,yy in [(336,335),(870,293),(1404,335)]:
    for s in [-1,1]:
        p=gp(xx+s*68,yy+55,.00015)
        rev(trim,p,gAxis,[(0,.00188),(.0009,.0019),(.0014,.00162)],12,True)
        line(black,[p+gAxis*.00147+X*x for x in [-.001,.001]],.000267,4)

outline=border([(-.208,-.078),(-.206,.001),(-.169,.059),(-.099,.089),(0,.100),(.108,.093),(.164,.058),(.201,.003),(.204,-.077),(.122,-.082),(-.118,-.082)],6)
def outlineCurve(dx,dy,rz,dh=0):
    return [gauges+X*x*dx+gUp*(y*dy+dh)+gAxis*rz for x,y in outline]
grid(trim,[outlineCurve(*p) for p in [(1,1,-.01),(1.01,1,.005),(1.04,1.04,.074),(1.06,1.05,.113),(1.07,1.09,.129),(1.09,1.12,.132)]],True)
grid(satin,[outlineCurve(*p) for p in [(1.09,1.12,.132),(1.105,1.18,.129),(1.12,1.25,.126),(1.14,1.26,.105)]],True)
for name,xx,yy,r,theta in [('Speed',870,293,.055,207),('RPM',1404,335,.044,207),('Temp',265,335,.032,227),('Fuel',403,335,.031,19)]:
    center=gp(xx,yy,.0051);group(name,center)
    d=X*cos(radians(theta))+gUp*sin(radians(theta));perp=np.cross(gAxis,d)
    pts=[center+d*e+perp*u for e,u in [(-.011,-.0017),(r,-.000865),(r,.000865),(-.011,.0017)]]
    # The narrow tapered needles carry a tiny bevel and cast a shadow on the face.
    grid(back,[pts,[v+gAxis*.001 for v in pts]],True)
    face(back,[v+gAxis*.001 for v in pts])
    rev(trim,center,gAxis,[(-.003,.0065),(.0004,.0076),(.0024,.0076),(.0034,.0071),(.0045,.0058),(.0051,.004),(.0054,.002)],32,True)
    rev(black,center,gAxis,[(-.0029,.0076),(-.0022,.0081),(.0001,.0079)],32)
    group()
# A slightly bowed anti-glare cover. The centre is higher than the bezels and
# the lens edge meets the rubber channel behind the cluster hood.
lensPaths=[]
for dy in np.linspace(-1,1,7):
    points=[]
    for dx in np.linspace(-1,1,23):
        y=dy*(.069+.01*(1-dx**4))
        points.append(gauges+X*.1915*dx+gUp*y+gAxis*(.0121+.0076*(1.-dx*dx)+.001*(1-dy*dy)))
    lensPaths.append(points)
grid(acrylic,lensPaths)
# Recess the gauge pack into a deeper curved surround with a sealing channel.
grid(column,[outlineCurve(*p) for p in [(1.018,1.016,.005),(.979,.968,.014),(.967,.938,.023),(.967,.931,.026),(.989,.944,.031),(1.035,1.014,.055)]],True)
grid(black,[outlineCurve(*p) for p in [(.968,.943,.015),(.955,.93,.018),(.958,.925,.023),(.964,.932,.026)]],True)
for xx in [-.186,.186]:
    cp=gauges+X*xx-gUp*.056+gAxis*.025
    rev(trim,cp,gAxis,[(-.012,.0061),(.001,.0061),(.0016,.0048)],16,True)
    rev(dark,cp,gAxis,[(.0016,.00365),(.0023,.00325)],10,True)
    for vec in [gUp,X]:line(black,[cp+gAxis*.00236+vec*dx for dx in [-.0023,.0023]],.00046,4)
# Trip-reset shaft with a scalloped finger grip.
cyl(trim,gp(1165,480,.0003),gp(1165,480,.025),.0025)
rev(dark,gp(1165,480,.023),gAxis,[(0,.0036),(.003,.0037),(.004,.003)],16,True)
# Soft-rim wheel with a broad sculpted four-spoke pad and stamped horn buttons.
hub=V(-.36,.872,-.254)
up=unit(V(0,1,-.42));axis=np.cross(X,up)
wf=(X,up,axis)
def hp(x,y,d=0):return hub+X*x+up*y+axis*d
# A low two-piece moulded column housing, including the actual parting line.
# The flattened shoulder keeps the lower edge of the speedometer unobstructed.
collar=[]
def shoulderRing(depth,width,height):
    return [hp(width*copysign(abs(cos(q))**.63,cos(q)),height*copysign(abs(sin(q))**.73,sin(q))-.013,depth)
            for q in np.arange(96)*tau/96]
for d,rx,ry in [(-.283,.078,.052),(-.239,.075,.05),(-.199,.073,.049),(-.107,.066,.048),(-.091,.066,.049),(-.086,.066,.049),(-.081,.065,.048),(-.066,.064,.047),(-.057,.059,.046),(-.045,.054,.043),(-.022,.042,.041)]:
    collar.append(shoulderRing(d,rx,ry))
grid(column,collar,True)
face(column,collar[0]);face(column,collar[-1])
grid(black,[shoulderRing(d,.0667,.0493) for d in [-.09,-.0875]],True)
for x in [-1,1]:
    line(black,[hp(.066*x,-.018,-.102),hp(.061*x,-.018,-.059)],.001,4)
for s in [-1,1]:
    # Turn signal and wiper stalks with collared lever caps.
    d=unit(s*X+axis*.19+up*.07)
    root=hp(.034*s,-.013,-.092)
    rev(trim,root,d,[(0,.013),(.048,.011),(.098,.009),(.112,.014),(.168,.014),(.172,.01)],20,True)
    # Articulated spindle boot, graduated grip and recessed end plug.
    rev(soft,root,d,[(.023,.017),(.03,.018),(.035,.015),(.037,.016),(.041,.016),(.043,.013),(.048,.014),(.052,.010)],48)
    rev(matte,root,d,[(.105,.011),(.11,.0141),(.115,.01484),(.117,.0148),(.119,.0138),(.12,.0141),(.16,.0142),(.163,.01488),(.166,.01483),(.171,.0137),(.173,.0117),(.1734,.01)],56,True)
    cross=unit(np.cross(d,axis));radial=np.cross(cross,d)
    for t in np.arange(40)*tau/40:
        point=root+(cross*sin(t)+radial*cos(t))*.01464
        cyl(trim,point+d*.111,point+d*.116,.00041,7,False)
        cyl(trim,point+d*.163,point+d*.167,.00044,7,False)
    rev(trim,root,d,[(.1734,.0098),(.174,.009),(.1743,.006)],42,True)
    for l in [.119,.143,.152,.162]:
        rev(black,root,d,[(l-.00058,.01494),(l+.00058,.01494)],40)
    for l in [.137,.139,.158]:box(silver,root+d*l+axis*.0148,(.0012,.006,.0007),.0003,wf,0,2)
    # White pad-printed marks on the two stalks, wrapped around the barrel.
    def pictogram(path):
        pts=[root+d*(.121+u*.001)+(radial*cos(v*.073)+cross*sin(v*.073))*.01482 for u,v in path]
        line(silver,pts,.00038,6)
    if s<0:
        pictogram([(2,4),(0,3),(-1,1),(-1,-1),(0,-3),(2,-4),(4,-4),(4,4),(2,4)])
        for k in (-3,-1,1,3):pictogram([(5,k),(9,k+1)])
    else:
        pictogram([(-1,3),(1,-3),(4,-4),(8,-4),(11,-3),(13,3),(9,2),(4,2),(-1,3)])
        pictogram([(6,2),(2,-3)])
    if s==1:
        rev(metal,hp(.06,-.032,-.124),d,[(0,.014),(.006,.015),(.012,.012)],16,True)
        box(black,hp(.082,-.034,-.121),(.037,.021,.011),.005,wf)
        # Cast ignition bezel, key head and split ring below the column.
        rim=hp(.093,-.035,-.118)
        rev(trim,rim,d,[(-.012,.0156),(-.004,.0164),(-.001,.016),(0,.0148)],24,True)
        rev(metal,rim,d,[(0,.0146),(.0018,.0132),(.002,.0115)],24,True)
        box(black,rim+d*.014,(.028,.021,.009),.007,wf)
        box(pad,rim+d*.016,(.023,.018,.0105),.004,wf)
        line(metal,[rim+d*.025+X*.008*cos(t)+Y*(.011*sin(t)-.012) for t in np.linspace(0,tau,22)],.00093,5)
        fob=rim+d*.025-Y*.043
        box(soft,fob,(.021,.044,.008),.006,wf,n=4)
        box(trim,fob+axis*.004,(.017,.038,.002),.006,wf,n=3)
        for h in [-.008,.007]:
            box(blade,fob+axis*.005+up*h,(.013,.011,.003),.004,wf,n=3)

# Moulded T100 wheel. A wide pad forks below the round horn button into
# two low spokes. The rim has a single mould joint, not a stitched cover.
group('Steering',hub)
points=[];rimUV=[];rimDU=[]
nq,nf=432,52
def rimShape(q):
    grip=abs(cos(q))**9
    rx=.0156+.00183*grip
    rr=.1775-.00038*cos(2*q)
    rz=.01725+.00057*cos(q*36)*(.25+.75*grip)
    # Slightly broader palm rest and the shallow thumb ledge at 10 and 2.
    thumb=exp(-((abs(cos(q))-.917)/.045)**2)*max(0,sin(q)*2)
    return rx+.0027*thumb,rr-.0021*thumb,rz+.00185*thumb
for q in np.arange(nq+1)*tau/nq:
    dr=X*cos(q)+up*sin(q)
    rx,rr,rz=rimShape(q)
    ring=[]
    for f in np.arange(nf+1)*tau/nf:
        ring.append(hub+dr*(rr+rx*cos(f))-axis*rz*sin(f))
        rimUV.append([f/tau,11*q/tau])
        rimDU.append(unit(-dr*rx*sin(f)-axis*rz*cos(f)))
    points.append(ring)
grid(wheel,points)
rimCount=len(rimUV)
def rimPoint(q,f):
    direction=X*cos(q)+up*sin(q)
    rx,rr,rz=rimShape(q)
    return hub+direction*(rr+rx*cos(f))+axis*rz*sin(f)
for a,b in [(-.426,pi+.426),(pi+.96,tau-.96)]:
    line(trim,[rimPoint(t,pi+.064) for t in np.linspace(a,b,151)],.000426,4)
# Separate upper and lower guide rails keep the two concave roots of
# the T100 spokes smooth. Each cross-section goes all the way around
# the back, without overlapping triangles at the base of the horn.
rail_top=border([(0,.069),(.024,.066),(.043,.061),(.058,.052),(.069,.038),(.076,.019),
                 (.080,-.004),(.085,-.026),(.093,-.042),(.106,-.052),(.122,-.056),
                 (.137,-.055),(.151,-.049),(.161,-.042),(.168,-.042)],25,False)
rail_base=border([(0,-.08),(.024,-.081),(.046,-.085),(.063,-.093),(.076,-.104),
                  (.087,-.121),(.093,-.132),(.098,-.137),(.104,-.139),(.113,-.135),
                  (.128,-.123),(.142,-.107),(.154,-.089),(.162,-.071),(.168,-.061)],25,False)
def dome(x,y):
    radius=hypot(x,y)
    return .039-.013*(x/.165)**2-.013*(y/.15)**2-.011*min(1,radius/.17)**3
def section(x):
    u=abs(x)
    low,high=[np.interp(u,rail[:,0],rail[:,1]) for rail in (rail_base,rail_top)]
    half=(high-low)*.5
    mid=low+half
    thick=.013+.032*exp(-(u/.092)**4)
    shape=[]
    for q in np.arange(72)*tau/72:
        # Rounded rectangle, gently narrowing towards the wheel rim.
        cy=cos(q);cz=sin(q)
        y=mid+half*copysign(abs(cy)**.485,cy)
        z=dome(x,y)+.00085+thick*(copysign(abs(cz)**.575,cz)-1)
        shape.append(hp(x,y,z))
    return shape
rings=[section(x) for x in np.linspace(-.168,.168,257)]
grid(pad,rings,True)
face(pad,rings[-1]);face(pad,rings[0][::-1])
for s in (-1,1):
    trace=border([(.009,.058),(.03,.055),(.052,.044),(.064,.021),(.07,-.007),(.076,-.038),(.093,-.063),(.115,-.074),(.138,-.077),(.152,-.073)],10,False)
    def mould(x,y):
        low,high=[np.interp(x,rail[:,0],rail[:,1]) for rail in (rail_base,rail_top)]
        v=abs((2*y-high-low)/(high-low))
        thick=.013+.032*exp(-(x/.092)**4)
        return dome(x,y)+.00085+thick*(max(0,1-v**(2/.485))**(.575/2)-1)
    line(trim,[hp(x*s,y,mould(x,y)+.00009) for x,y in trace],.00061,7)
    line(wheel,[hp(x*s,y-.00105,mould(x,y-.00105)+.00017) for x,y in trace],.00051,6)
    angle=-.597 if s>0 else pi+.597
    line(trim,[rimPoint(angle,t) for t in np.linspace(0,tau,52)],.00052,7)
# Circular horn with a genuine recessed gap, rolled edge and embossed emblem.
c=hp(0,.009,.038)
rev(black,c,axis,[(-.009,.044),(.0011,.0443),(.0019,.0434),(.0023,.0412)],128,True)
rev(graphite,c,axis,[(0,.04126),(.003,.0411),(.0045,.0404),(.00553,.0388),(.0065,.036),(.0071,.031),(.0079,.022),(.0084,.014),(.00855,.008)],144,True)
def horn(x,y,d=0):
    return c+X*x+up*y+axis*(.00872-1.98*(x*x+y*y)+d)
shape=border([(-.023,.0046),(-.019,.0081),(-.01,.0098),(0,.0093),(.01,.0098),(.019,.0081),(.023,.0046),(.021,-.0012),(.013,-.007),(.006,-.0087),(0,-.0091),(-.006,-.0087),(-.013,-.007),(-.021,-.0012)],5)
grid(inlay,[[horn(x*k,y*k,h) for x,y in shape] for k,h in [(1.025,0),(1,.00083),(.906,.0008),(.90,.00042)]],True)
grid(ivoryEdge,[[horn(x*k,y*k,h) for x,y in shape] for k,h in [(1.014,.00079),(.988,.00125),(.952,.00132)]],True)
for s in (-1,1):
    fan=border([(.0025,-.0069),(.005,.0004),(.011,.0056),(.0198,.0066),(.0191,.0046),(.012,.003),(.006,-.0022)],5)
    grid(inlay,[[horn(x*s*k,y*k,h) for x,y in fan] for k,h in [(1.06,.00036),(.99,.00122),(.94,.00132)]],True)
    face(inlay,[horn(x*s*.968,y*.968,.00134) for x,y in fan])
line(inlay,[horn(0,y,.00074) for y in np.linspace(-.0083,.0089,9)],.00081,6)
line(ivoryEdge,[horn(.00041,y,.0013) for y in np.linspace(-.0083,.0089,9)],.00028,5)
# Small relief horn pictogram.
line(inlay,[horn(x,y-.029,.00031) for x,y in [(-.004,-.0018),(-.002,-.0018),(.001,-.003),(.001,.003),(-.002,.0018),(-.004,.0018),(-.004,-.0018)]],.000438,5)
for r in [.002,.00372]:
    line(inlay,[horn(.0013+cos(u)*r,sin(u)*r-.029,.00036) for u in np.linspace(-.728,.728,8)],.000351,4)
group()
# Directional outlets. Each stack has a shadow reveal, ABS bezel, moulded
# polishing lip, offset vertical vanes and movable-looking roller tabs.
def vent(outline,base=O,axes=(X,Y,Z),amount=5):
    p=border(outline,12)
    inset(black,p,base,[(-.013,1.103),(-.003,1.103),(.001,1.083)],False,axes)
    inset(blade,p,base,[(-.007,1.092),(-.001,1.079),(.0016,1.071),(.0027,1.052),(.0027,1.031),(.0018,1.009),(-.001,1.0),(-.009,.993)],False,axes)
    inset(ivoryEdge,p,base,[(.00273,1.044),(.00279,1.037)],False,axes)
    inset(black,p,base,[(-.010,1.01)],True,axes)
    lo,hi=p.min(0),p.max(0)
    def span(p,j,h):
        pts=[]
        for a,b in zip(p,np.roll(p,1,axis=0)):
            if (a[j]>h)!=(b[j]>h):pts.append(a[1-j]+(b[1-j]-a[1-j])*(h-a[j])/(b[j]-a[j]))
        return min(pts),max(pts)
    def pos(x,y,z):return base+axes[0]*x+axes[1]*y+axes[2]*z
    for x in np.linspace(lo[0]+.009,hi[0]-.009,6):
        d,e=span(p,0,x)
        box(trim,pos(x,.5*(e+d),-.007),(.00175,e-d,.0045),.0008,axes,.00048,2)
    ys=np.linspace(lo[1]+.0107,hi[1]-.0103,amount)
    angle=-.136
    flow=(axes[0],axes[1]*cos(angle)+axes[2]*sin(angle),axes[2]*cos(angle)-axes[1]*sin(angle))
    for y in ys:
        d,e=span(p,1,y)
        d+=.0006;e-=.0006
        cen=pos(.5*(e+d),y,-.0028)
        box(blade,cen,(e-d,.00234,.0087),.001,flow,.00079,7)
        box(satin,cen+flow[2]*.00441,(e-d,.00086,.00043),.00029,flow,.000103,4)
        box(ivoryEdge,cen+flow[2]*.00436+flow[1]*.00058,(e-d,.00024,.00025),.000084,flow,.00003,2)
    y=ys[(amount-1)//2]
    d,e=span(p,1,y);x=.47*(e-d)+d
    box(black,pos(x,y,.0021),(.029,.008,.0079),.003,axes)
    box(satin,pos(x,y,.0041),(.026,.0076,.007),.0027,axes,.00188,5)
    box(dark,pos(x,y+.00263,.0074),(.021,.00097,.0011),.0004,axes,.00026,2)
    for end in (d+.002,e-.002):
        rev(trim,pos(end,y,-.002),axes[0],[(-.0022,.0027),(.0022,.0027)],16,True)
    for i in range(-4,5):
        box(trim,pos(x+i*.00218,y,.00743),(.00068,.00351,.001),.00028,axes,.00025,2)
# Curving visor and raised surround at the top of the centre stack.
stack=V(-.003,.707,-.405)
v=unit(V(0,1,-.135));w=np.cross(X,v);sf=(X,v,w)
sp=lambda x,y,z=0:stack+X*x+v*y+w*z
shell=border([(-.149,.215),(-.137,.234),(-.103,.234),(-.039,.220),(.026,.197),(.083,.173),(.121,.15),(.139,.129),(.15,.096),(.15,.026),(.147,-.093),(.141,-.145),(.129,-.177),(.105,-.2),(.07,-.214),(-.058,-.217),(-.094,-.212),(-.12,-.196),(-.14,-.166),(-.15,-.119),(-.154,.013),(-.155,.145)],6)
inset(dash,shell,stack,[(-.17,1.125),(-.124,1.108),(-.078,1.092),(-.042,1.065),(-.021,1.047),(-.014,1.029),(-.008,1.012),(-.004,1.003),(-.002,.993),(-.001,.981)],True,sf)
inset(black,shell,stack,[(-.003,.99),(.0001,.979),(-.001,.94)],True,sf)
inset(satin,shell,stack,[(-.003,.969),(.001,.968),(.003,.952),(.004,.935)],True,sf)
# The outer pair of side panel cheeks curve into each other around the IP.
for side in [-1,1]:
    cheek=border([(side*x,y) for x,y in [(.127,.143),(.144,.106),(.146,.026),(.144,-.128),(.137,-.164),(.121,-.186),(.088,-.21)]],6,False)
    grid(dash,[[sp(x+side*dx,y,z) for x,y in cheek] for dx,z in [(.049,-.142),(.037,-.077),(.023,-.034),(.012,-.013),(.006,-.007),(.004,-.003)]])
vent([(-.129,.194),(-.126,.21),(-.104,.207),(-.049,.191),(-.026,.181),(-.019,.164),(-.004,.116),(-.011,.111),(-.097,.111),(-.11,.12)],sp(0,0,.016),sf,6)
vent([(-.014,.175),(.008,.171),(.057,.153),(.097,.134),(.117,.117),(.111,.111),(.02,.111),(.009,.114)],sp(0,0,.016),sf,4)
# Wrap the driver's outer vent and instrument dimmer in a single curved part.
p=border([(-.729,.748),(-.717,.801),(-.688,.839),(-.633,.872),(-.569,.897),(-.548,.892),(-.544,.869),(-.551,.765),(-.556,.702),(-.576,.676),(-.622,.668),(-.69,.67),(-.721,.692)],8)
inset(dash,p,V(0,0,-.469),[(-.148,1.085),(-.09,1.055),(-.054,1.043),(-.029,1.03),(-.016,1.008),(-.009,.991),(-.005,.972)],True)
inset(black,p,V(0,0,-.469),[(-.009,.978),(-.004,.961)],True)
inset(satin,p,V(0,0,-.469),[(-.008,.958),(-.004,.95),(-.002,.927),(-.001,.909)],True)
vent([(-.705,.768),(-.682,.81),(-.638,.842),(-.581,.866),(-.568,.862),(-.567,.843),(-.572,.769),(-.581,.758),(-.663,.756),(-.695,.758)],V(0,0,-.455),amount=6)
# Passenger-side outlet with a separate quarter-window demister above it.
p=border([(.597,.821),(.608,.843),(.68,.834),(.718,.814),(.725,.781),(.721,.724),(.695,.704),(.627,.707),(.606,.729)],7)
inset(dash,p,V(0,0,-.479),[(-.14,1.024),(-.076,1.053),(-.027,1.017),(-.009,.984),(-.003,.959)],True)
vent([(.616,.787),(.626,.803),(.679,.8),(.698,.789),(.704,.757),(.695,.728),(.674,.723),(.628,.726),(.618,.741)],V(0,0,-.468),amount=5)
for i in range(6):
    x=.618+i*.0127
    line(trim,[V(x,.813,-.475),V(x+.01,.828-.00146*i,-.477)],.0024,6)
# Headlamp levelling, dimmer drum and blank button.
box(trim,V(-.635,.712,-.466),(.144,.055,.014),.027,bevel=.004,n=8)
box(black,V(-.635,.712,-.46),(.136,.046,.006),.022,n=8)
box(blade,V(-.635,.712,-.455),(.129,.042,.012),.021,n=8)
box(trim,V(-.635,.706,-.446),(.107,.025,.009),.012,n=7)
box(black,V(-.651,.706,-.441),(.031,.021,.005),.007)
box(satin,V(-.651,.706,-.439),(.026,.017,.007),.005)
for i in range(4):
    box(aqua,V(-.661,.7+i*.0033,-.4348),(.002,.0016,.0007),.0004,n=2)
box(black,V(-.616,.706,-.441),(.018,.021,.006),.005)
for i in range(8):
    y=-.008+i*.00225
    box(blade,V(-.616,.706+y,-.435+y*y*45),(.014,.00153,.0019),.00061,n=2)
for i in range(3):box(silver,V(-.601,.701+i*.0045,-.4398),(.00216,.0015,.00068),.00044,n=2)
# Upper switch rail with recessed digital clock and three individual pushers.
box(black,sp(0,.079,.008),(.268,.041,.018),.02,sf,n=8)
box(trim,sp(0,.079,.014),(.263,.036,.014),.018,sf,.003,n=8)
for s in [-1,1]:
    p=border([(-.028,-.016),(-.029,.015),(-.02,.016),(.011,.016),(.023,.011),(.027,0),(.022,-.011),(.011,-.016)],5)
    p[:,0]*=s
    inset(blade,p,sp(.098*s,.079,.021),[(-.009,1),(-.002,1),(0,.987),(.001,.931)],True,sf)
    box(black,sp(.066*s,.079,.021),(.007,.032,.004),.003,sf,n=4)
    box(satin,sp(.066*s,.079,.022),(.0045,.026,.004),.002,sf,n=4)
    box(dark,sp(.066*s,.079,.024),(.0013,.022,.001),.00054,sf,n=3)
for r in [.006,.009]:
    pts=[sp(.094+r*cos(t),.077+r*sin(t),.0226) for t in np.arange(4)*tau/3+pi/2]
    line(red,pts,.00071,6)
line(silver,[sp(-.103+.006*cos(t),.079+.006*sin(t),.0223) for t in np.linspace(1.45,4.87,8)],.00058,5)
for t in [-.0034,0,.0034]:line(silver,[sp(-.102,.079+t,.0223),sp(-.092,.079+t,.0223)],.00054,5)
line(silver,[sp(-.098+x,.079+y,.0223) for x,y in [(0,.006),(-.001,.001),(.001,-.002),(0,-.006)]],.00052,5)
cyl(black,sp(-.083,.079,.022),sp(-.083,.079,.0229),.00235)
box(trim,sp(0,.103,.015),(.246,.002,.001),.00059,sf,0,2)
box(black,sp(.001,.079,.021),(.077,.024,.004),.012,sf,.001,8)
box(dark,sp(.001,.079,.022),(.073,.0213,.004),.0105,sf,.001,8)
box(gloss,sp(.001,.079,.0235),(.069,.019,.004),.0094,sf,.001,8)
# Seven-segment VFDs, common to the clock and the radio.
def sevenseg(a,t,x,y,h,c,unlit):
    segments=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg']
    for char in t:
        if char in '.:':
            for dy in ([.3,.73] if char==':' else [.949]):
                a.ellipse((x,y+dy*h,x+h*.092,y+(dy+.09)*h),c)
            x+=.229*h
        else:
            for i,coords in enumerate([(.1,0,.44,0),(.505,.059,.505,.435),(.505,.568,.505,.936),(.077,1.,.44,1.),(.034,.568,.034,.936),(.034,.059,.034,.435),(.083,.5,.443,.5)]):
                x0,y0,x1,y1=coords
                shade=c if 'abcdefg'[i] in segments[int(char)] else unlit
                a.line([(x+(x0+(1.-y0)*.076)*h,y+y0*h),(x+(x1+(1.-y1)*.076)*h,y+y1*h)],shade,int(h*.087))
            x+=.735*h
img=Image.new('RGB',(480,128),'#121e22');a,write=typography(img)
sevenseg(a,'17:42',95,18,89,'#a2edd8','#213d3d')
display=material('ClockGlass','ffffff',.194,.112,art=img,emit='80cfbb')
card(display,sp(.001,.079,.02557),.048,.013,sf)
for i in [-1,0,1]:
    box(black,sp(.046,.079+i*.009,.022),(.011,.006,.003),.003,sf)
    box(dark,sp(.046,.079+i*.009,.024),(.007,.0037,.003),.0017,sf,.001,5)
# Separate climate face. Dual blue/red segmented band matches the original.
img=Image.new('RGB',(1548,711),'#37383b');a,write=typography(img)
for i in range(27):
    t=254-i*226/26
    a.line((dial(t,289,274,180),dial(t,289,274,212)),'#4e8db7' if i<17 else '#e27053',22)
    if 6<=i<17:
        a.line((dial(t,289,274,207-(i-6)*2.65),dial(t,289,274,212)),'#e27053',21)
for i in range(5):write(*dial(152-31*i,774,249,153),['OFF','1','2','3','4'][i],37,ink,True)
def flowIcon(x,y,k):
    if k<4:
        a.ellipse((x-2,y-25,x+10,y-13),ink)
        a.line(((x,y-8),(x+9,y+8),(x+19,y+3)),ink,6)
        a.line(((x-21,y-8),(x-11,y+17),(x+14,y+17)),ink,6)
        if k<2:
            a.polygon([(x+5,y+21),(x+22,y+21),(x+14,y+32)],ink)
        if k in [1,2]:
            a.line((x-31,y-18,x-10,y-18),ink,5)
            a.polygon([(x-14,y-25),(x-4,y-18),(x-14,y-11)],ink)
    if k>=3:
        if k==3:y-=31;x+=12
        a.arc((x-22,y-18,x+22,y+22),200,335,ink,5)
        a.line(((x-21,y-7),(x-14,y+13),(x+14,y+13),(x+21,y-7)),ink,4)
        for d in [-7,0,7]:a.line([(x+d+1.5*sin(q*.51),y+9-q) for q in range(16)],ink,3)
for i in range(5):flowIcon(*dial(239-48*i,1263,274,197),i)
for i in [-1,1]:
    x=774+i*184;y=427
    a.line(((x-42,y-10),(x-26,y-6),(x-17,y-14),(x+10,y-14),(x+18,y-5),(x+43,y+1),(x+43,y+13),(x-42,y+13),(x-42,y-10)),ink,4)
    if i<0:a.line(((x-31,y-19),(x+9,y+8)),ink,4)
    else:a.arc((x-14,y-7,x+18,y+11),180,500,ink,3)
    a.polygon([(x+4,y-1),(x+2,y+7),(x+13,y+8)],ink)
hvac=material('Climate','ffffff',.685,art=img,emit='53544c')
box(trim,sp(0,-.001,.007),(.266,.124,.013),.01,sf)
card(hvac,sp(0,-.001,.014),.258,.1185,sf)
for x,y,r,t in [(-.0812,.012,.0249,.67),(0,.017,.0175,.65),(.0812,.012,.0249,1.08)]:
    cen=sp(x,y,.015)
    rev(black,cen,w,[(-.002,r*1.1),(.001,r*1.085),(.0032,r*1.01),(.0027,.71*r)],56,True)
    rev(dark,cen,w,[(.001,r*1.051),(.0032,r*1.034),(.0035,r*1.011)],56)
    rev(matte,cen,w,[(0,r),(.007,r),(.009,r*.989),(.011,.927*r),(.012,.833*r),(.012,.588*r),(.0102,.4*r)],56,True)
    d=X*cos(t)+v*sin(t);knob=(d,np.cross(w,d),w)
    for q in np.arange(66)*tau/66:
        radial=X*cos(q)+v*sin(q)
        point=cen+radial*(r-.00017)
        cyl(trim,point+w*.0032,point+w*.0081,.00052,8,False)
    # Domed ABS fins and recessed line running down the centre.
    box(matte,cen+w*.016,(r*1.965,r*.729,.019),r*.321,knob,.006,8)
    box(black,cen+w*.0256,(r*.946,.00183,.00062),.00082,knob,.00024,4)
    sign=-1 if x<0 else 1
    box(silver,cen+w*.0257+d*(r*.69*sign),(r*.354,.00214,.00064),.00054,knob,.0003,5)
    box(ivoryEdge,cen+w*.0247+knob[1]*(r*.222),(r*1.55,.00094,.00109),.00042,knob,.00017,3)
curve=border([(-.118,.023),(-.104,.041),(-.077,.05),(-.051,.049),(-.01,.047),(.067,.049),(.103,.045),(.118,.031),(.119,.001),(.107,-.017),(.089,-.024),(.063,-.022),(.049,-.015),(.04,-.011),(-.038,-.012),(-.052,-.015),(-.069,-.024),(-.089,-.024),(-.108,-.016),(-.118,-.001)],6)
inset(dark,curve,sp(0,0,.014),[(0,1.005),(.0012,1.003),(.0014,.996),(.0002,.994)],False,sf)
box(satin,sp(0,-.038,.014),(.107,.026,.006),.012,sf,.00243,7)
box(black,sp(0,-.038,.017),(.094,.012,.002),.004,sf,.0009)
box(trim,sp(-.017,-.038,.021),(.028,.021,.015),.008,sf,.0057,8)
box(matte,sp(-.017,-.038,.028),(.016,.017,.003),.005,sf,.0013)
box(silver,sp(-.017,-.038,.02967),(.00161,.011,.00058),.00047,sf)
for s in [-1,1]:
    box(black,sp(.107*s,-.043,.014),(.04,.019,.005),.0097,sf,.002,7)
    box(trim,sp(.107*s,-.043,.017),(.036,.017,.0078),.008,sf,.003,7)
    cyl(aqua if s<0 else black,sp(.115*s,-.042,.021),sp(.115*s,-.042,.022),.002)
# Climate labels sit on the key caps.
img=Image.new('RGB',(224,64),'#28292d');a,write=typography(img)
write(111,31,'A/C',42,ink,True)
ac=material('AirCondition','ffffff',.58,art=img,emit='666963')
card(ac,sp(-.103,-.042,.02114),.019,.0055,sf)
line(silver,[sp(.101+u,.042*-1+y,.021) for u,y in [(-.005,-.0028),(-.005,.0028),(.005,.0028),(.005,-.0028),(-.005,-.0028)]],.00037,4)
for u in [-.003,0,.003]:line(silver,[sp(.101+u+.00048*sin(q*2*pi),-.042+.0028*q,.021) for q in np.linspace(-1,1,6)],.00029,4)
# Recessed single-DIN head unit with segmented display, removable bezel,
# machined volume knob and small separate polycarbonate keys.
box(black,sp(0,-.106,.006),(.246,.081,.013),.006,sf)
box(satin,sp(0,-.106,.011),(.227,.073,.014),.006,sf,.003,6)
box(trim,sp(0,-.106,.015),(.206,.061,.012),.004,sf)
box(black,sp(0,-.106,.021),(.19,.054,.007),.004,sf)
box(gloss,sp(0,-.106,.024),(.185,.049,.008),.0035,sf,.0032,6)
box(dark,sp(.006,-.101,.027),(.109,.033,.004),.003,sf)
box(black,sp(.006,-.101,.029),(.106,.03,.004),.002,sf)
box(trim,sp(0,-.073,.018),(.208,.004,.006),.001,sf)
box(black,sp(.002,-.077,.021),(.119,.0024,.006),.001,sf)
img=Image.new('RGB',(924,235),'#0c231f');a,write=typography(img)
for i,t in enumerate(['AF','TA','PTY','REG','CT','RDS','ST','EQ','LOUD','LOC','DX']):
    write(47+i*82,21,t,24,'#9cc897' if i in (0,5,6,9) else '#335343',True)
sevenseg(a,'103.7',280,58,98,'#bbd88f','#21382f')
write(192,104,'FM  1',42,'#9acd88',True);write(639,133,'MHz',33,'#77c288')
for j in range(6):
    for i in range(8):
        ht=[3,5,4,6,3,2,4,3][i]
        x=710+i*23;y=152-j*17
        a.rectangle([x,y,x+16,y+11],'#7bc598' if j<ht else '#254437')
for i in range(39):
    x=56+21*i
    a.rectangle([x,191,x+13,209 if i%5==0 else 204],'#96ca9f' if i<23 else '#32523d')
stereo=material('RadioLCD','ffffff',.24,.03,art=img,emit='80e5b3')
card(stereo,sp(.006,-.101,.0312),.102,.0261,sf)
# Underlit preset strip. All graphics share one atlas, including tiny labels.
labels=['BND','1','2','3','4','5','6','DISP','SRC','RPT','SEL','MODE','EQ','SCAN','AUX']
img=Image.new('RGB',(len(labels)*109,68),'#191d1f');a,write=typography(img)
for i,t in enumerate(labels):
    xp=54+109*i
    write(xp,32,t,32 if len(t)<3 else 26,'#9acda6',True)
legend=material('RadioKeys','ffffff',.49,art=img,emit='6f9379')
def radioKey(i,x,y,width,h):
    box(trim,sp(x,y,.029), (width,h,.004),.0017,sf,.001,4)
    left,right=i/len(labels),(i+1)/len(labels)
    dx=width*.43;dy=h*.43
    geom(legend,[sp(x+u,y+z,.03118) for u,z in [(-dx,-dy),(dx,-dy),(dx,dy),(-dx,dy)]],[(0,1,2),(0,2,3)],[[left,1],[right,1],[right,0],[left,0]])
for i in range(8):radioKey(i,-.04+.0136*i,-.123,.01255,.0073)
for i in range(4):radioKey(8+i,.073,-.089-.011*i,.0147,.0086)
for i in range(3):radioKey(12+i,-.085,-.089-.014*i,.012,.0088)
box(black,sp(.086,-.097,.03),(.005,.014,.003),.001,sf)
box(metal,sp(.086,-.0967,.031),(.0015,.0085,.002),.0004,sf)
cyl(inlay,sp(.085,-.12,.028),sp(.085,-.12,.03),.0038,14)
cyl(black,sp(.085,-.12,.03),sp(.085,-.12,.031),.002,14)
cyl(red,sp(-.085,-.12,.028),sp(-.085,-.12,.03),.0022,14)
vol=sp(-.062,-.105,.029)
rev(dark,vol,w,[(-.002,.0167),(.002,.0167),(.004,.0155),(.005,.0148)],48,True)
rev(aqua,vol,w,[(.004,.0154),(.005,.0152),(.0054,.0149)],48)
rev(matte,vol,w,[(.004,.0146),(.009,.0146),(.012,.0139)],48,True)
for q in np.arange(36)*tau/36:
    point=vol+(X*cos(q)+v*sin(q))*.01439+w*.004
    cyl(trim,point,point+w*.006,.00056,5,False)
rev(metal,vol,w,[(.009,.0147),(.011,.0149),(.012,.0146),(.0125,.0133),(.0125,.0129)],48)
rev(dark,vol,w,[(.012,.0135),(.0126,.0129),(.0127,.0107),(.0135,.0094)],40,True)
rev(metal,vol,w,[(.0134,.0093),(.0138,.0088),(.014,.0074),(.0143,.0044)],40,True)
line(gloss,[vol+(X+v)*u+w*.0145 for u in [-.008,-.0048]],.0006,5)
# Storage pocket and a shallow rounded pull for the ashtray.
box(satin,sp(0,-.163,.006),(.23,.044,.017),.009,sf,.003)
box(trim,sp(0,-.163,.012),(.22,.038,.009),.007,sf,.003)
box(black,sp(0,-.163,.015),(.212,.031,.004),.005,sf)
box(matte,sp(0,-.183,.013),(.221,.007,.015),.002,sf)
box(dark,sp(0,-.183,.021),(.196,.0014,.002),.00051,sf)
box(black,sp(0,-.199,.004),(.171,.021,.009),.007,sf)
box(trim,sp(0,-.199,.009),(.165,.017,.007),.005,sf)
box(blade,sp(0,-.195,.012),(.084,.004,.007),.001,sf)
# Transmission tunnel, gathered boot and manual five-speed knob.
tf=(X,-Z,Y)
box(pad,V(0,.387,-.091),(.176,.742,.145),.032,tf,.025)
box(black,V(0,.453,-.097),(.151,.172,.028),.039,tf,.007)
for x,z,wid,deep in [(0,.325,.147,.147),(0,-.269,.127,.088),(.047,.132,.048,.207)]:
    box(trim,V(x,.46,z),(wid,deep,.021),.013,tf)
    box(black,V(x,.47,z),(wid-.008,deep-.008,.005),.011,tf,.001)
rev(trim,V(-.072,.458,-.354),Y,[(-.013,.018),(.019,.018),(.021,.017)],18,True)
rev(metal,V(-.072,.479,-.354),Y,[(0,.017),(.002,.016),(.002,.014),(-.003,.014)],24)
# Inset green power-socket ring, raised safety collar and gathered leather boot.
rev(aqua,V(-.072,.48,-.354),Y,[(0,.014),(.002,.0139),(.0026,.011)],32)
rev(matte,V(-.072,.48,-.354),Y,[(0,.012),(.006,.0118),(.008,.0101)],36,True)
for i in [-1,0,1]:box(silver,V(-.071+i*.004,.4885,-.354),(.002,.006,.00071),.00034,tf,0,2)
boot=[]
for i in range(77):
    t=i/76;y=.462+.132*t
    def point(q):
        r=.068-.051*t+.005*cos(q*5+12*t)+.006*sin(6*q-14*t)*sin(pi*t)+.004*sin(21*t+sin(q*3))
        return V(r*copysign(abs(cos(q))**.81,cos(q))+.004*t,y+sin(q*4+i/10)*.004,-.097+r*1.13*copysign(abs(sin(q))**.83,sin(q))+.023*t)
    boot.append([point(q) for q in np.arange(120)*tau/120])
grid(soft,boot,True)
for q in [16,36,82,104]:
    line(matte,[pts[q] for pts in boot],.00145,8)
    for side in [-1,1]:
        for i in range(1,74,3):
            line(thread,[boot[j][q+side*2]+Y*.00021 for j in [i,i+1,i+2]],.00041,6)
c=V(.004,.585,-.074)
rev(trim,c,Y,[(-.01,.018),(.002,.021),(.013,.019),(.017,.014)],40,True)
rev(metal,c,Y,[(.012,.018),(.014,.019),(.016,.017)],48)
rev(matte,c,Y,[(.014,.016),(.025,.022),(.032,.026),(.041,.031),(.047,.0318),(.054,.0316),(.061,.029),(.065,.027),(.068,.0241),(.069,.0227),(.07,.0205)],52,True)
rev(dark,c,Y,[(.0695,.0205),(.0704,.0205),(.0708,.0196),(.0705,.0189)],52,True)
img=Image.new('RGB',(384,384),'#202125');a,write=typography(img)
a.line((51,192,333,192),ink,7)
for i,t in enumerate(['R','1','3','5']):
    x=51+i*94
    a.line((x,137,x,192 if i in (0,3) else 241),ink,7);write(x,105,t,46,ink,True)
    if i in (1,2):write(x,274,str(i*2),49,ink,True)
shift=material('GearLegend','ffffff',.376,.138,art=img);disc(shift,c+Y*.07092,.0192,tf,56)
handle=V(-.022,.45,.28)
d=unit(V(0,.18,-1))
rev(wheel,handle,d,[(0,.024),(.027,.018),(.11,.014),(.12,.019),(.225,.017),(.234,.013)],18,True)
cyl(metal,handle+d*.233,handle+d*.244,.008)
for x,wid in [(-.508,.046),(-.387,.052),(-.269,.037)]:
    c=V(x,.438,-.79)
    box(trim,c,(wid,.087,.013),.007,sf)
    for n in range(5):box(black,c+w*.007+X*(n-2)*wid*.165,(.003,.069,.004),.001,sf,0,2)
# Curved door pull escutcheons and armrests, with a window rocker tray
# on the sloping top. Positive local depth points into the cabin.
for side in (-1,1):
    inward=-X*side
    ax=(Z,Y,inward)
    def door(u,y,h):return Z*u+Y*y+X*side*h
    base=door(-.402,.747,.708)
    p=border([(-.088,-.003),(-.082,.022),(-.048,.038),(.04,.038),(.072,.027),(.084,.005),(.077,-.026),(.046,-.034),(-.05,-.035),(-.078,-.027)],10)
    inset(column,p,base,[(-.007,1.14),(.004,1.12),(.013,1.06),(.016,1.015),(.016,.975),(.013,.95)],False,ax)
    inset(trim,p,base,[(.012,.98),(.015,.964),(.017,.935),(.016,.899),(.013,.86),(.011,.78)],False,ax)
    inset(black,p,base,[(.009,.862),(.012,.814)],True,ax)
    esc=door(-.402,.754,.687)
    lever=border([(-.057,.001),(-.049,.011),(.032,.009),(.051,.006),(.054,.0),(.049,-.005),(.023,-.006),(-.032,-.008),(-.052,-.007)],8)
    inset(dark,lever,esc,[(-.011,1),(-.001,1.006),(.002,.97),(.004,.83),(.0043,.58)],True,ax)
    rev(trim,esc-Z*.048,Y,[(-.022,.008),(-.008,.009),(.01,.009),(.02,.008)],28,True)
    box(blade,door(-.353,.73,.689),(.025,.01,.011),.004,ax,n=6)
    box(red,door(-.343,.73,.683),(.003,.007,.0008),.001,ax)
    p=border([(-.222,-.008),(-.204,.019),(-.16,.031),(-.055,.035),(.064,.034),(.166,.021),(.198,.004),(.19,-.013),(.108,-.034),(-.081,-.039),(-.177,-.027)],9)
    center=door(-.222,.596,.694)
    inset(column,p,center,[(-.029,1.05),(.022,1.008),(.041,.977),(.049,.905),(.052,.804),(.053,.62)],True,ax)
    inset(soft,p,center,[(.033,.997),(.035,.993),(.037,.991)],False,ax)
    pocket=door(-.199,.631,.675)
    box(satin,pocket,(.127,.039,.008),.016,(Z,inward,Y),.003,n=8)
    box(black,pocket+Y*.003,(.117,.03,.004),.013,(Z,inward,Y),.0016,n=8)
    for i in range(13):
        box(trim,pocket+Y*.005+Z*((i-6)*.008),(.0025,.024,.00145),.001,(Z,inward,Y),n=3)
    count=1 if side==1 else 2
    for j in range(count):
        c=door(-.353+j*.046,.633,.669)
        box(trim,c,(.032,.047,.012),.006,tf,.003,n=6)
        box(black,c+Y*.006,(.027,.04,.004),.0045,tf,.001,n=6)
        box(blade,c+Y*.008,(.021,.035,.007),.004,tf,.002,n=7)
        pts=[c+Y*.0118+X*x+Z*z for x,z in [(-.006,-.007),(.006,-.007),(.006,-.001),(-.003,-.001),(-.006,-.003),(-.006,-.007)]]
        line(silver,pts,.00044,6)
        for k in range(4):box(trim,c+Y*.0117+Z*(.005+k*.0024),(.017,.001,.0012),.00044,tf,n=3)
    # A thin welt follows the asymmetric fabric insert.
    p=border([(-.574,.657),(-.54,.748),(-.402,.796),(-.199,.811),(-.011,.806),(.087,.762),(.117,.656),(.09,.59),(-.05,.55),(-.412,.549),(-.538,.592)],12)
    inset(column,p,door(0,0,.711),[(0,1.016),(.004,1.013),(.006,1.006),(.0064,.999),(.005,.991),(.002,.985)],False,ax)
# Bake, in one pass, the contact of the component surfaces to vertex colour.
# This is not a light map, and animated controls remain independently movable.
def aoBake():
    vertices=[];faces=[];normals=[];base=0
    mapping={}
    for name in ['Cockpit','Steering']:
        for m,(v,f,uv) in geometry[name].items():
            if m in (acrylic,back,red,orange,metal):continue
            p=np.array(v)+pivots[name];tri=np.array(f)
            a,b,c=p[tri].transpose((1,0,2));norm=np.cross(b-a,c-a)
            n=np.zeros_like(p)
            for i in tri.T:np.add.at(n,i,norm)
            n[np.linalg.norm(n,axis=1)<1e-10]=Y
            n/=np.linalg.norm(n,axis=1,keepdims=True)
            vertices.append(p);faces.append(tri+base);normals.append(n)
            mapping[(name,m)]=slice(base,base+len(v))
            base+=len(v)
    with tempfile.TemporaryDirectory(dir='.') as folder:
        folder=Path(folder).resolve()
        np.savez(folder/'raw.npz',v=np.vstack(vertices),n=np.vstack(normals),f=np.vstack(faces))
        if os.getenv('DASH_SKIP_AO'):
            samples=np.ones(base)
        else:
            subprocess.run([os.getenv('BLENDER','blender'),'-t','2','-b','--factory-startup','--python-exit-code','1','--python',os.path.abspath(__file__),'--','--bake-visibility',str(folder)],check=True)
            samples=np.load(folder/'ao.npy')
    return {k:samples[s] for k,s in mapping.items()}
occlusion=aoBake()
def vertexTint(p,name,m,visibility):
    x,y,z=(p+pivots[name]).T
    # Soft cabin bounce, mainly visible on the leading edges and contact folds.
    s=.40+.60*visibility
    if m==column:s*=.71
    if m==trim:s*=.86
    if m==wheel:
        # The two subtly smoother hand positions of the moulded rim.
        s*=.92+.08*np.cos((y-.872)*24)
    if name=='Steering':
        # T100 high spots are smoother where the driver's hands rest.
        s*=.94+.08*np.sin((y-.871)*11)**2
    if m in (dash,pad,satin,blade):
        s*=np.interp(y,[.33,.58,.735,.826,.947],[.34,.53,.74,.947,1])
    if name=='Cockpit':
        s*=1-.19*np.exp(-((np.abs(x)-.739)/.056)**2)
    v=np.clip(np.column_stack([s,s**.981,s**.956]),.05,1)
    return np.uint8(np.column_stack([v,np.ones(len(v))])*255)

# Embedded glTF, no external image dependencies
root={'asset':{'version':'2.0','generator':'Terrikon T100 cockpit'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':mats,'accessors':[],'bufferViews':[],'images':[],'textures':[]}
buf=bytearray()
def accessor(array,dtype,target,kind):
    while len(buf)%4:buf.append(0)
    a=np.asarray(array,dtype=dtype)
    root['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,'target':target})
    buf.extend(a.tobytes())
    ac={'bufferView':len(root['bufferViews'])-1,'componentType':{'f':5126,'H':5123,'I':5125,'B':5121}[dtype],'count':len(a),'type':kind}
    if dtype=='B':ac['normalized']=True
    if dtype=='f':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    root['accessors'].append(ac)
    return len(root['accessors'])-1
for i,img in enumerate(images):
    stream=io.BytesIO()
    if i<6:img.save(stream,format='JPEG',quality=92,optimize=False,subsampling=0)
    else:img.save(stream,format='PNG')
    data=stream.getvalue()
    while len(buf)%4:buf.append(0)
    root['images'].append({'mimeType':'image/jpeg' if i<6 else 'image/png','bufferView':len(root['bufferViews'])})
    root['textures'].append({'source':i})
    root['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':len(data)})
    buf.extend(data)
verts=faces=calls=0
for name,parts in geometry.items():
    i=len(root['nodes'])
    root['scenes'][0]['nodes'].append(i)
    root['nodes'].append({'name':name,'translation':list(pivots[name]),'mesh':i})
    mesh={'name':name,'primitives':[]}
    root['meshes'].append(mesh)
    for m,(v,f,uv) in parts.items():
        p=np.asarray(v,dtype='f');tri=np.asarray(f)
        a,b,c=p[tri].transpose((1,0,2))
        nor=np.cross(b-a,c-a)
        keep=np.linalg.norm(nor,axis=1)>1.e-12
        if not np.all(keep):
            nor=nor[keep]
            used,back=np.unique(tri[keep].reshape(-1),return_inverse=True)
            tri=back.reshape(-1,3)
            p=p[used]
            if len(uv):uv=np.asarray(uv)[used]
        n=np.zeros_like(p)
        for corner in tri.T:np.add.at(n,corner,nor)
        rimSection=name=='Steering' and m==wheel
        if rimSection:
            ring=n[:rimCount].reshape(nq+1,nf+1,3)
            ring[0]=ring[-1]=ring[0]+ring[-1]
            ring[:,0]=ring[:,-1]=ring[:,0]+ring[:,-1]
        n[np.linalg.norm(n,axis=1)<1.e-12]=Y
        n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
        attrs={'POSITION':accessor(p,'f',34962,'VEC3'),'NORMAL':accessor(n,'f',34962,'VEC3')}
        ao=occlusion.get((name,m))
        if ao is not None:
            if len(ao)!=len(p):ao=ao[used]
            attrs['COLOR_0']=accessor(vertexTint(p,name,m,ao),'B',34962,'VEC4')
        if m in textureTypes:
            # Consistent shear projection for all moulded parts, optional artwork UVs for legends.
            if textureTypes[m]:
                size,amount=textureTypes[m]
                uv=np.stack([(p[:,0]+p[:,2]*.266)/size,(-p[:,1]+p[:,2]*.715)/size],1)
                # Tangent and handedness follow the projected U,V gradients.
                gu=V(1,0,.266);gv=V(0,-1,.715)
                tx=np.cross(gv,n)
                tx[np.linalg.norm(tx,axis=1)<1e-8]=X
                tx/=np.linalg.norm(tx,axis=1,keepdims=True)
                sign=np.where((tx@gu)>0,1.,-1.)
                tangent=np.column_stack([tx*sign[:,None],sign])
                if rimSection:
                    uv[:rimCount]=rimUV
                    tangent[:rimCount,:3]=np.asarray(rimDU)
                    tangent[:rimCount,3]=1
                attrs['TANGENT']=accessor(tangent,'f',34962,'VEC4')
            assert len(uv)==len(p)
            attrs['TEXCOORD_0']=accessor(uv,'f',34962,'VEC2')
        mesh['primitives'].append({'attributes':attrs,'material':int(m),'indices':accessor(tri.flatten(),'I' if len(p)>65535 else 'H',34963,'SCALAR')})
        verts+=len(p);faces+=len(tri);calls+=1
while len(buf)%4:buf.append(0)
root['buffers']=[{'byteLength':len(buf)}]
metadata=json.dumps(root,separators=(',',':'),allow_nan=False).encode()
metadata+=b' '*(-len(metadata)%4)
with open('cockpit.glb','wb') as out:
    out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
    out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
print(verts,'vertices',faces,'triangles',calls,'primitives')
