"""Build the fictional Vektor roadside filling station. Metres, +Y up, +Z to road.
Run python make.py with adjacent finish.py, NumPy, Pillow and SciPy installed.
"""
from finish import atlas, surface, yard
import json, struct, random
import numpy as np
from math import *
from collections import defaultdict
from functools import lru_cache

X,Y,Z=np.eye(3)
def V(*a):return np.array(a,float)
def unit(v):return v/max(1e-12,np.linalg.norm(v))
@lru_cache(None)
def srgb(code):
    x=V(*bytes.fromhex(code))/255
    return np.where(x>.04045,((x+.055)/1.055)**2.4,x/12.92)
def C(v):
    if isinstance(v,str):return srgb(v)
    return np.asarray(v,float)
materials=[]
def material(name,colour="ffffff",metal=0,rough=.55,emission=None,opacity=1.):
    p={'baseColorFactor':[*C(colour),opacity],'metallicFactor':metal,'roughnessFactor':rough}
    m={'name':name,'pbrMetallicRoughness':p,'doubleSided':True}
    if emission:m['emissiveFactor']=list(C(emission))
    if opacity<1:m['alphaMode']='BLEND'
    materials.append(m)
    return len(materials)-1
pa=material('Painted steel',metal=.204,rough=.396)
st=material('Galvanized',metal=.71,rough=.425)
con=material('Concrete',rough=.911)
br=material('Clinker',rough=.817)
mat=material('Fittings',metal=.065,rough=.535)
win=material('Store glass',metal=.236,rough=.101,opacity=.30)
lite=material('Fluorescent',rough=.24,emission='ffeabe')
ground=material('Forecourt asphalt',rough=.745)
ad=material('Lettering',rough=.394,emission='55504a')
steel=material('Chrome',metal=.841,rough=.275)
dark='182631'; deep='10171d'; edge='5b605e'; ivory='efeedd'; white='fffcf4'; blue='155879'; navy='113d59'; petrol='14506b'; yellow='ffc143'; orange='e16b24'; red='b53524'; zinc='9e9d96'; cement='aeab9e'
for m in [pa,st,con,br]:
    materials[m]['pbrMetallicRoughness']['baseColorTexture']={'index':0}
materials[ground]['pbrMetallicRoughness']['baseColorTexture']={'index':1}
materials[ad]['pbrMetallicRoughness']['baseColorTexture']={'index':2}
materials[ad]['emissiveTexture']={'index':2}
sheet,coords=atlas()
textures=[('Rain and oxidation',surface()),('Worn asphalt and contact shadows',yard()),('Pumps and advertising',sheet)]
parts=defaultdict(lambda:defaultdict(lambda:[[],[],[],[]]))
origin={'Vektor':V(0,0,0)}
group='Vektor'
rng=random.Random(2421)
def mesh(m,p,f,c,uv=None):
    v,t,j,tc=parts[group][m]
    p=np.asarray(p)-origin[group]
    t.extend(np.asarray(f)+len(v))
    v.extend(p)
    j.extend(np.broadcast_to(C(c),p.shape))
    if m in [pa,st,con,br]:
        height=np.ptp(p[:,1])
        uv=np.column_stack(((p[:,0]+p[:,2]*.94)/2.34,(p[:,1] if height>.014 else p[:,2])/-2.19))
        if height<.014:uv[:,0]=p[:,0]/2.34
    if uv is not None:tc.extend(uv)
def label(name,p,w,h,u=X,v=Y,tint=1):
    a,b,c,d=coords[name]
    q=np.asarray(p);U=u*w*.5;V0=v*h*.5
    mesh(ad,[q-U+V0,q-U-V0,q+U-V0,q+U+V0],[[0,1,2],[0,2,3]],tint,[(a,b),(a,d),(c,d),(c,b)])
def surf(m,rows,c=1,closed=False):
    a=np.asarray(rows)
    h,w,_=a.shape
    f=[]
    for i in range(h-1):
        for j in range(w if closed else w-1):
            u=i*w+j;v=i*w+(j+1)%w
            f.extend([[u,v,v+w],[u,v+w,u+w]])
    mesh(m,a.reshape((-1,3)),f,np.broadcast_to(C(c),a.shape).reshape(-1,3))
def cap(m,p,c=1):
    mesh(m,p,[(0,i,i+1) for i in range(1,len(p)-1)],c)
def rect(a,b,r,n=2):
    r=min(a*.998,b*.998,r)
    return np.array([[(a-r)*s+r*cos(t),(b-r)*j+r*sin(t)] for i,(s,j) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for t in np.linspace(i*pi*.5,(i+1)*pi*.5,n+1)])
def solid(m,c,w,h,d,r,colour=1,axes=(X,Y,Z),n=2,lip=.0):
    # A thin radiused extrusion. Ends are split for flat shading.
    u,v,z=axes
    c=np.array(c)
    lip=min(w*.24,h*.24,d*.415,lip)
    levels=[(-d*.5,0),(d*.5,0)] if not lip else [(-d*.5,lip),(-d*.5+lip,0),(d*.5-lip,0),(d*.5,lip)]
    g=[c+np.outer(q[:,0],u)+np.outer(q[:,1],v)+k*z for k,b in levels for q in [rect(w*.5-b,h*.5-b,max(.001,r-b),n)]]
    surf(m,g,colour,True)
    cap(m,g[0][::-1],colour);cap(m,g[-1],colour)
def box(m,p,size,c=1,axes=(X,Y,Z)):
    p=np.array(p)
    q=np.array(size)[:,None]*np.asarray(axes)*.5
    for i in range(3):
        a,b=q[(i+1)%3],q[(i+2)%3]
        for s in (-1,1):
            u=p+s*q[i];cap(m,[u-a-b,u+a-b,u+a+b,u-a+b],c)
def base(axis):
    u=unit(np.cross(axis,Z if abs(axis[2])<.9 else Y))
    return u,np.cross(axis,u)
def turn(m,p,axis,profile,c=1,n=20,caps=False):
    axis=unit(axis)
    u,v=base(axis)
    t=np.arange(n)*tau/n
    circ=np.outer(np.cos(t),u)+np.outer(np.sin(t),v)
    ring=[p+k*axis+r*circ for k,r in profile]
    surf(m,ring,c,True)
    if caps:
        cap(m,ring[0],c if C(c).ndim<2 else C(c)[0,0])
        cap(m,ring[-1],c if C(c).ndim<2 else C(c)[-1,0])
def tube(m,path,r,c,n=5,loop=False):
    p=np.asarray(path)
    if loop:p=np.vstack((p,p[0]))
    t=np.arange(n)*tau/n
    g=[]
    for i,a in enumerate(np.gradient(p,axis=0)):
        a=unit(a)
        if i==0:u,v=base(a)
        v=unit(np.cross(a,u))
        u=np.cross(v,a)
        g.append(p[i]+r*(np.outer(np.cos(t),u)+np.outer(np.sin(t),v)))
    surf(m,g,c,True)
def rod(m,p,q,r,c,n=5):
    tube(m,[p,q],r,c,n)
def bolt(m,p,axis,r,d,c,n=8):
    turn(m,np.array(p),axis,[(0,r),(d,r)],c,n,True)
def rectwall(m,p,size,c,ao=.57,axes=(X,Y,Z)):
    p=np.asarray(p);x,y,z=np.asarray(size)*.5
    u,v,w=axes
    base=[p+u*a*x+w*b*z for a,b in [(1,1),(1,-1),(-1,-1),(-1,1)]]
    levels=[(-1,ao),(-.70,.96),(.66,1),(.98,.837),(1,.59)]
    surf(m,[[q+t*y*v for q in base] for t,k in levels],[[C(c)*k for q in base] for t,k in levels],True)
    cap(m,[q+y*v for q in base],c)
def pipe(m,path,r,c,n=6):
    pts=np.asarray(path)
    tube(m,pts,r,c,n)
def edgebox(m,p,size,c,axes=(X,Y,Z)):
    # On a flat thin sheet, separate vertical material joints catch light.
    box(m,p,size,c,axes)
def unit2(a):
    x=V(cos(a),0,-sin(a));z=np.cross(x,Y)
    return x,Y,z
def wear(p,u,w,h):
    # Oxidized chips and wash marks along lower seams of painted sheets.
    p=np.array(p)
    for i in range(round(w*4.75)):
        q=p+u*rng.uniform(-w*.5,w*.5)
        b=rng.uniform(.002,.021);dh=rng.uniform(.003,h*.34)
        cap(mat,[q-u*b,q+u*b*.7,q+u*b*.43+Y*dh*.69,q+u*b*.08+Y*dh,q-u*b*.33+Y*dh*.73],rng.choice(['865e43','79553e','86573b','7c745e','392e28']))
# Raised yard with weathering baked into the asphalt. Top is at y=0.075.
box(con,[0,-.565,0],[25.9,1.27,16.9],'615d53')
mesh(ground,[[-12.95,.075,-8.45],[-12.95,.075,8.45],[12.95,.075,8.45],[12.95,.075,-8.45]],[[0,1,2],[0,2,3]],1,[[0,0],[0,1],[1,1],[1,0]])
# Rear edge with faded alternating curb blocks, two parking stops.
for z in [-6.91]:
    for x in [7.17,9.87]:
        solid(con,[x,.173,z],1.61,.192,.195,.025,'938c7d',n=1,lip=.014)
        for t in [-.53,0,.53]:
            box(pa,[x+t,.177,z+.1],[.22,.117,.014],yellow)
for i in range(24):
    x=-12.38+i*1.074
    box(con,[x,.155,-8.302],[1.065,.16,.238],['a59980','605e51'][i%2])
# A roadside pylon with opposing price boards and folded aluminium edges.
po=V(-10.89,0,6.1)
px,py,pz=unit2(.897)
axis=(px,py,pz)
solid(con,po+Y*.213,2.035,.279,.942,.057,'89877e',axis,2,.026)
for sx in [-1,1]:
    p=po+sx*.687*px
    box(st,p+Y*2.39,[.133,4.27,.237],zinc,axis)
    box(steel,p+Y*.362,[.27,.046,.387],'706856',axis)
    for sz in [-1,1]:
        bolt(st,p+sz*.138*pz+Y*.389,Y,.039,.037,edge,6)
solid(pa,po+Y*3.104,1.897,4.014,.436,.089,navy,axis,3,.037)
for s in [-1,1]:
    p=po+pz*s*.226+Y*3.105
    box(st,p,[1.807,3.911,.026],zinc,axis)
    label('price',p+pz*s*.017,1.762,3.853,px*s)
    for k in (-1,1):
        box(pa,po+Y*3.08+px*.928*k,[.067,3.901,.412],navy,axis)
    box(pa,po+Y*4.057+pz*.228*s,[1.845,.066,.029],orange,axis)
box(st,po+Y*5.13,[1.85,.049,.46],'8b8e88',axis)
# Canopy shell. Continuous soffit with transverse box beams, drip edge and
# lapped upper flashing, fascia panels, a branded band and a folded cornice.
cx=.485; cz=1.15
ax=6.875;az=3.333
roof=V(cx,4.976,cz)
solid(pa,roof,ax*2,az*2,.907,.161,navy,(X,Z,Y),3,.042)
solid(pa,roof+Y*.465,ax*2+.09,az*2+.09,.07,.159,'c4c6bc',(X,Z,Y),3,.012)
solid(pa,roof-Y*.473,ax*2-.034,az*2-.038,.067,.153,'c5c6b7',(X,Z,Y),3)
solid(pa,roof-Y*.499,ax*2-.24,az*2-.24,.046,.14,'b6b8ad',(X,Z,Y),3)
for off,h,c in [(-.405,.063,orange),(-.324,.102,yellow),(-.236,.042,ivory),(.411,.035,'7293a0')]:
    solid(pa,roof+Y*off,ax*2+.036,az*2+.036,h,.174,c,(X,Z,Y),3)
for u,v,length,depth in [(X,Z,ax,az),(Z,X,az,ax)]:
    for s in [-1,1]:
        a=roof+v*s*(depth+.032)
        repeat=int(2*length/1.49)
        for t in np.linspace(-length+.18,length-.18,repeat+1):
            box(st,a+u*t+Y*.064,[.017,.61,.009],'426476',(u,Y,v))
            for h in [-.168,.363]:bolt(st,a+u*t+Y*h+v*s*.007,v*s,.013,.01,'8e9690',6)
        wear(a-Y*.436,u,length*2-.42,.092)
        # Lettering faces outwards independently on all four elevations.
        label('brand',a+Y*.077+v*s*.021,3.332,.562,np.cross(Y,v*s))
        if length>6:
            for k in [-1,1]:
                p=a+u*k*5.56
                for j,col in enumerate((orange,yellow,ivory)):
                    h0=p+u*(j-.98)*.245+v*s*.023
                    cap(pa,[h0-u*.224-Y*.185,h0-u*.045-Y*.185,h0+u*.181+Y*.351,h0+Y*.351],col)
for z in np.linspace(-2.87,2.87,18):
    box(st,[cx,4.445,cz+z],[13.375,.024,.022],'989885')
for z in [-2.49,2.49]:
    box(pa,[cx,4.386,cz+z],[13.215,.096,.231],'b8b9b0')
    for x in [-4.84,-1.62,1.82,5.08]:
        p=V(cx+x,4.32,cz+z)
        box(st,p,[1.327,.071,.392],'858982')
        box(lite,p-Y*.043,[1.233,.027,.328],'feeccb')
        for dx in [-.417,.417]:
            box(st,p-Y*.058+X*dx,[.018,.012,.345],'8d8a82')
# Flashed roof ridges, short drain stands and external corrugated rain pipes.
for x in np.linspace(-6.43,6.43,27):
    box(st,[cx+x,5.49,cz],[.036,.039,6.35],'a8a99d')
for x in [-2.83,3.80]:
    for z in [cz-.18,cz+.18]:
        box(st,[x,4.404,z],[2.28,.136,.112],'8a8e87')
# Islands, posts and pump cabinets. The forecourt lanes run left to right.
for idx,x in enumerate([-2.83,3.8]):
    p=V(x,0,cz)
    solid(con,p+Y*.151,4.10,1.08,.152,.277,'77756d',(X,Z,Y),4,.024)
    solid(con,p+Y*.216,4.05,1.03,.046,.253,'aca697',(X,Z,Y),4,.009)
    for s in [-1,1]:
        for i in range(11):
            box(pa,p+V((i-5)*.321,.167,s*.542),[.311,.092,.008],yellow if i%2 else '323231')
        # Rounded impact rail with colour breaks.
        end=p+X*(1.765*s)
        path=[end+V(0,.23,-.33),end+V(0,.684,-.33),end+V(0,.765,-.31),end+V(0,.804,-.24),end+V(0,.804,.24),end+V(0,.765,.31),end+V(0,.684,.33),end+V(0,.23,.33)]
        pipe(pa,path,.041,yellow,8)
        for k in [-1,1]:
            q=end+Z*(.33*k)
            bolt(st,q+Y*.235,Y,.085,.033,'615f54')
            bolt(mat,q+Y*.482,Y,.042,.098,deep,8)
        bolt(mat,end+Y*.804-Z*.064,Z,.042,.128,deep,8)
    col=p-X*.691
    rectwall(con,col+Y*.498,[.751,.535,.735],'8d887c')
    rectwall(pa,col+Y*2.56,[.606,3.799,.591],'d5d3c3')
    box(pa,col+Y*.944,[.646,.574,.632],navy)
    box(pa,col+Y*1.267,[.628,.094,.62],yellow)
    for k in [-1,1]:
        box(pa,col+Y*2.92+X*.279*k,[.04,3.074,.607],'e5e1d5')
    for h in [4.23,4.119]:
        box(st,col+Y*h,[.713,.066,.689],'807d75')
    box(pa,col+Y*4.34,[1.05,.21,.763],navy)
    rod(st,col+X*.314+Y*.24,col+X*.314+Y*4.334,.049,'898979',9)
    for y in [.795,2.33,3.668]:bolt(st,col+X*.314+Y*y,Y,.053,.052,'464840',9)
    for s in [-1,1]:
        sq=col+Y*3.434+Z*.316*s
        solid(pa,sq,.458,.588,.044,.032,navy,n=2)
        label(str(1+idx*2+(s<0)),sq+Z*s*.024,.35,.485,X*s)
        label('warning',col+Z*s*.301+Y*2.253,.487,.137,X*s)
        wear(col+Z*s*.312+Y*1.32,X,.558,.135)
    # Fire extinguisher, pressure line, retaining band, valve and handle.
    ext=col-X*.428
    turn(pa,ext,Y,[(.351,.061),(.363,.104),(.399,.111),(.85,.111),(.898,.094),(.927,.039),(.978,.036)],red,12,True)
    bolt(st,ext+Y*.644,Y,.113,.163,'c3c0ac',12)
    bolt(mat,ext+Y*.962,Y,.048,.077,deep,8)
    box(mat,ext+Y*1.045-X*.051,[.182,.035,.041],deep)
    pipe(mat,[ext+V(0,1.01,0),ext+V(-.12,1.,.017),ext+V(-.148,.899,.027),ext+V(-.144,.584,.038)],.014,deep,6)
    # Twin-sided three-grade dispenser.
    c=p+X*.602
    rectwall(mat,c+Y*.327,[1.329,.172,.72],'2c302f')
    rectwall(pa,c+Y*.799,[1.247,.915,.662],'dcd9c9')
    solid(pa,c+Y*1.498,1.222,.679,.554,.044,navy,n=2,lip=.017)
    solid(pa,c+Y*1.878,1.371,.174,.704,.053,ivory,n=2,lip=.024)
    box(pa,c+Y*1.898,[1.376,.043,.71],orange)
    for s in [-1,1]:
        face=Z*s;u=X*s
        q=c+face*.338
        box(pa,q+Y*.72,[1.198,.552,.024],navy)
        box(pa,q+Y*.444,[1.206,.062,.032],yellow)
        label('brand',q+Y*.632+face*.014,.971,.171,u)
        wear(q+Y*.357+face*.014,X,1.135,.07)
        top=c+face*.292+Y*1.518
        solid(mat,top,.528,.368,.074,.019,deep,n=2)
        label('display',top+face*.039,.48,.299,u)
        for j in range(3):
            g=['95','92','ДТ'][j]
            b=c+u*(j-1)*.376+Y*1.101+face*.349
            box(mat,b,[.35,.181,.019],deep)
            label(g,b+face*.011,.319,.157,u)
        # Small breaks in the black bezel and metal key caps.
        for j in range(3):
            for k in range(4):
                box(mat,top+u*(.339+.059*j)+Y*(.115-.057*k)+face*.02,[.046,.043,.048],['a8aaa4','a5a6a0','e1b356'][j])
        box(mat,top-u*.42,[.181,.239,.045],deep)
        for k in [-1,1]:
            bolt(pa,top-u*.42+Y*.049*k+face*.023,face,.033,.016,red if k<0 else '27936f',8)
        for k in [-1,1]:
            bolt(st,q+Y*.937+u*k*.557,face,.015,.007,zinc,6)
        for i in range(3):
            color=['187b56','234e8a','d55a21'][i]
            y0=1.72-.009*i
            h=.342+i*.061
            a=c+X*(i-1)*.336+face*.355
            b=a+Y*h
            start=c+X*s*(.586+.022*i)+Z*s*(.162-.091*i)+Y*y0
            # Hoses are parameterised as hanging, gently coiled lengths.
            points=[start,start+X*s*.098-Y*.042,start+X*s*.164-Y*.134,start+X*s*.192-Y*.244,start+X*s*.202-Y*.575,start+X*s*.177-Y*.912,start+X*s*.131-Y*1.096,start+X*s*.079-Y*1.164, b+X*s*.241+face*.071+Y*.052,b+X*s*.115+face*.087+Y*.018,b+X*s*.012+face*.092,b-X*s*.038+Y*.007+face*.091,b-X*s*.081+Y*.036+face*.098,b-X*s*.091+Y*.084+face*.097,b-X*s*.073+Y*.156+face*.11,a+face*.115+Y*.659,a+face*.13+Y*.796]
            pipe(mat,points,.0165,'17191a',6)
            # Nozzle and plated spout.
            nozzle=a+face*.087+Y*.841
            box(mat,nozzle-face*.059,[.103,.274,.039],'171817')
            pipe(pa,[nozzle+face*.044-Y*.047,nozzle+face*.053+Y*.041,nozzle+face*.017+Y*.104,nozzle-face*.019+Y*.112],.035,color,7)
            pipe(steel,[nozzle-face*.017+Y*.123,nozzle-face*.053+Y*.164,nozzle-face*.129+Y*.18],.016,'b8aea0',6)
            pipe(mat,[nozzle-Y*.044,nozzle+X*.065-Y*.035,nozzle+X*.054+Y*.068,nozzle+Y*.087],.009,edge,5)
    for s in [-1,1]:
        for h in np.linspace(.578,.897,8):
            box(mat,c+X*s*.626+Y*h,[.011,.012,.386],'373934')
# The cashier's building has brick piers, a glazed shopfront, insulated
# upper siding, shelving, a counter, boxed goods and a folding steel door.
cx=-1.9;fz=-3.94
box(con,[cx,.196,-6.04],[11.355,.248,4.31],'74746a')
box(mat,[cx,.308,-6.04],[11.188,.049,4.179],'5c5750')
rectwall(br,[cx,1.732,-8.024],[11.20,3.187,.232],'a46a4c')
for s in [-1,1]:
    rectwall(br,[cx+s*5.492,1.732,-6.04],[.216,3.187,4.19],'a66e4f')
    for i in range(26):
        box(con,[cx+s*5.607,.384+i*.107,-6.04],[.012,.011,4.16],'837766')
# Masonry wall, glazed openings and recessed entrance to the shop.
for a,b in [(-7.496,-6.521),(-3.993,-3.558),(-2.154,-1.744),(1.575,3.692)]:
    w=b-a;mid=(a+b)*.5
    rectwall(br,[mid,1.739,-4.094],[w,3.158,.309],'975737')
    for j in range(24):
        h=.337+j*.104
        box(con,[mid,h,-3.935],[w,.014,.013],'978571')
        k=a+(.018 if j%2 else .174)
        while k<b-.024:
            box(con,[k,h+.052,-3.935],[.012,.095,.013],'978571')
            k+=.32
for a,b in [(-6.521,-3.993),(-1.744,1.575)]:
    mid=(a+b)*.5;w=b-a
    rectwall(br,[mid,.491,-4.083],[w,.612,.272],'a47352')
    box(con,[mid,.807,-4.04],[w+.08,.093,.423],'c2c2ad')
    box(st,[mid,2.597,-4.037],[w,.084,.173],'a4a99e')
    for x in np.linspace(a+.03,b-.03,4):
        box(pa,[x,1.694,-4.048],[.069,1.796,.133],ivory)
    for y in [.864,2.199,2.564]:
        box(pa,[mid,y,-4.038],[w,.062,.147],ivory)
    cap(win,[[a+.018,.841,-4.065],[b-.018,.841,-4.065],[b-.018,2.553,-4.065],[a+.018,2.553,-4.065]],'9db3b5')
    # Shelves inside the lit windows. Uneven gaps between cartons and bottles.
    for j,h in enumerate([.924,1.251,1.579]):
        box(mat,[mid,h,-4.313],[w-.164,.036,.461],'716050')
        for k,x in enumerate(np.linspace(a+.279,b-.315,13)):
            if rng.random()<.25:continue
            hue=rng.choice(['ab631f','c0974c','765631','2c5048','9b3925','70865a','ccba8d'])
            h0=rng.uniform(.123,.211)
            if j==2:
                bolt(mat,[x,h+.019,-4.204],Y,.048,h0,hue,7)
                bolt(mat,[x,h+h0+.019,-4.204],Y,.023,.052,'817051',6)
                bolt(mat,[x,h+.065,-4.204],Y,.049,.058,'e5d5a5',7)
            else:box(mat,[x,h+h0*.5+.019,-4.224],[.13,h0,.146],hue)
    # Small brackets retaining the inner shelving.
    for j in (-1,1):
        box(pa,[mid+(w*.5-.146)*j,1.388,-4.442],[.033,1.216,.026],'907656')
    box(lite,[mid,2.476,-4.241],[w*.73,.041,.067],'fce6b8')
# Aluminium door with a kicked lower panel and large push handle.
entry=-2.856
box(mat,[entry,1.469,-4.063],[1.382,2.282,.041],navy)
box(win,[entry,1.58,-4.037],[1.206,1.915,.017],'556873')
for i in [-1,1]:
    box(pa,[entry+i*.658,1.455,-4.001],[.082,2.294,.129],ivory)
for h in [.349,.765,2.551]:
    box(pa,[entry,h,-3.998],[1.329,.078,.152],ivory)
box(st,[entry,.559,-3.957],[1.259,.34,.066],zinc)
pipe(steel,[V(-2.344,1.197,-3.981),V(-2.344,1.197,-3.847),V(-2.344,1.66,-3.847),V(-2.344,1.66,-3.981)],.026,'dfdfd5',8)
label('hours',[entry,1.717,-4.011],.591,.464)
for h,d,z in [(.188,.164,-3.781),(.121,.094,-3.417)]:
    box(con,[entry,h,z],[1.944,d,.39],'969689')
    box(pa,[entry,h+d*.5,z+.159],[1.945,.005,.046],yellow)
box(mat,[entry,.277,-3.757],[1.325,.012,.31],'33312a')
label('coffee',[2.564,1.643,-3.906],1.061,1.325)
box(pa,[2.564,1.643,-3.92],[1.087,1.357,.021],zinc)
label('oil',[-5.119,1.588,-3.957],.912,.651)
box(pa,[-5.119,1.588,-3.98],[.962,.688,.039],zinc)
# Common corrugated roof, narrow galvanized panels and fascia.
box(con,[cx,2.953,-4.092],[11.2,.725,.311],'82745e')
solid(pa,[cx,3.342,-6.04],11.744,4.678,.197,.09,navy,(X,Z,Y),2)
box(pa,[cx,3.009,-3.882],[11.259,.681,.179],ivory)
for x in np.linspace(-7.48,3.681,52):
    box(st,[x,3.001,-3.784],[.016,.677,.019],'b9b8a7')
box(pa,[cx,3.333,-3.713],[11.667,.086,.055],yellow)
box(pa,[cx,3.239,-3.712],[11.667,.059,.054],orange)
for x in np.linspace(-7.55,3.75,33):
    box(st,[x,3.46,-6.04],[.034,.049,4.555],'73818a')
for s in [-1,1]:
    box(pa,[cx+5.775*s,3.29,-6.04],[.19,.084,4.673],yellow)
    rod(st,[cx+5.698*s,3.224,-4.013],[cx+5.698*s,.391,-4.013],.07,'8e8a7d',9)
    for h in [.664,1.682,2.632]:
        bolt(st,[cx+5.698*s,h,-4.013],Y,.078,.044,'4e4740',10)
for x in [-6.812,.973]:
    box(st,[x,2.617,-3.834],[.576,.107,.116],edge)
    box(lite,[x,2.597,-3.769],[.542,.061,.041],'f4e3ba')
solid(pa,[entry,3.034,-3.7],4.356,.64,.19,.054,navy,n=2,lip=.022)
label('shop',[entry,3.04,-3.598],4.254,.568)
solid(pa,[2.085,3.012,-3.7],1.658,.592,.19,.054,navy,n=2,lip=.023)
label('pricebar',[2.085,3.011,-3.598],1.554,.523)
# Caged condenser at the service end, backing pipes and stack.
box(pa,[4.029,.881,-5.796],[.681,1.536,2.062],'888b7b')
for h in np.linspace(.386,1.371,23):
    box(st,[4.378,h,-5.81],[.033,.021,1.844],'535b5c')
for z in [-6.65,-4.929]:
    box(mat,[4.028,.187,z],[.872,.224,.128],'363436')
    pipe(st,[[3.694,.979,z],[4.166,1.198,z],[4.166,2.352,z],[3.58,2.352,z]],.048,'737d7a',6)
for x in [-6.586,1.872]:
    bolt(st,[x,3.429,-7.21],Y,.14,.581,'777f7e',12)
    turn(st,V(x,4.035,-7.21),Y,[(0,.261),(.134,.052)],'868783',12,True)
# Waste container and protective cage at the rear corner.
rectwall(pa,[-9.18,.701,-5.7],[1.511,1.069,1.324],'42685a')
box(st,[-9.18,1.244,-5.7],[1.568,.083,1.391],'6c7163')
for i in [-1,1]:
    for j in [-1,1]:
        bolt(mat,[-9.18+i*.541,.171,-5.7+j*.44],X,.096,.073,deep,8)
    box(pa,[-9.18+i*.348,.72,-5.03],[.067,1.064,.047],'566b54')
# Underground utility covers in the rear parking area.
for x in [7.174,9.85]:
    p=V(x,.076,-5.659)
    bolt(st,p,Y,.358,.009,'363635',20)
    bolt(st,p+Y*.009,Y,.313,.006,'65594b',20)
    for j in range(-4,5):
        h=sqrt(.273**2-(j*.061)**2)
        box(st,p+V(0,.016,.061*j),[2*h,.005,.011],'3d3832')
# Cast iron drainage grilles, gutters and painted lip on the loading edge.
for x0 in (-7.81,7.99):
    p=V(x0,.079,2.239)
    box(st,p,[.34,.005,3.98],'484540')
    box(mat,p+Y*.004,[.282,.004,3.94],deep)
    for dz in np.linspace(-1.91,1.91,48):
        box(st,p+V(0,.01,dz),[.316,.012,.027],rng.choice(['6b635b','615f58','746e62']))
    for dz in (-1.428,-.49,.49,1.428):
        box(st,p+V(0,.009,dz),[.032,.024,.944],'695e52')
# Rubber boot scraper at the entrance.
for j in range(11):
    box(mat,[entry,.287,-3.882+j*.024],[1.235,.009,.012],'201f1d')
# Hinges and key plate.
for j in (.828,1.215,2.213):
    bolt(steel,[entry-.626,j,-3.933],Y,.023,.084,'bdb89c',7)
bolt(steel,[-2.341,1.114,-3.982],Z,.035,.011,zinc)
# Drain spouts return over the rear pad, with a leaf guard and elbow.
for dx in [-5.98,5.98]:
    p=V(.485+dx,4.421,1.15-3.183)
    tube(st,[p+Y*.17,p,p+V(0,-.074,.042),p+V(0,-.092,.218)],.069,'777f7b',9)
    bolt(mat,p+V(0,-.092,.218),Z,.062,.007,deep)
# A battered wall-mounted fuse cabinet and louvred door.
p=V(-7.532,1.607,-5.535)
box(pa,p,[.215,.913,.586],'858c88')
for j in range(6):
    box(st,p+V(-.108,.245+j*.024,0),[.013,.011,.416],edge)
pipe(st,[p-Y*.359,p-Y*.613,p-Y*1.525],.031,'655e50',7)
# Store materials once and batch all components by moving node and material.
doc={'asset':{'version':'2.0','generator':'Terrikon Vektor procedural station'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':materials,'accessors':[],'bufferViews':[]}
buf=bytearray()
def acc(data,dtype,kind,normalized=False):
    while len(buf)%4:buf.append(0)
    a=np.asarray(data,dtype=dtype)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,'target':34963 if kind=='SCALAR' else 34962})
    buf.extend(a.tobytes())
    ac={'bufferView':len(doc['bufferViews'])-1,'componentType':{'f':5126,'H':5123,'B':5121}[dtype],'count':len(a),'type':kind}
    if normalized:ac['normalized']=True
    if dtype=='f':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    doc['accessors'].append(ac)
    return len(doc['accessors'])-1
verts=faces=calls=0
coords=[]
for name,geo in parts.items():
    i=len(doc['nodes'])
    doc['scenes'][0]['nodes'].append(i)
    doc['nodes'].append({'name':name,'translation':origin[name].tolist(),'mesh':i})
    prim=[]
    doc['meshes'].append({'name':name,'primitives':prim})
    for m,(v,f,col,uv) in geo.items():
        p=np.asarray(v);tri=np.asarray(f)
        a,b,c=p[tri].transpose((1,0,2))
        nor=np.cross(b-a,c-a)
        keep=np.linalg.norm(nor,axis=1)>1.e-12
        nor=nor[keep]
        used,back=np.unique(tri[keep].reshape(-1),return_inverse=True)
        tri=back.reshape(-1,3)
        p=p[used];col=np.asarray(col)[used]
        n=np.zeros_like(p)
        for corner in tri.T:np.add.at(n,corner,nor)
        n[np.linalg.norm(n,axis=1)<1.e-12]=Y
        n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
        attrs={'POSITION':acc(p,'f','VEC3'),'NORMAL':acc(n,'f','VEC3')}
        if uv:
            attrs['TEXCOORD_0']=acc(np.asarray(uv)[used],'f','VEC2')
        if np.min(col)<1:
            colours=np.clip(col*255+.5,0,255).astype('B')
            colours=np.column_stack([colours,np.full(len(col),255,dtype='B')])
            attrs['COLOR_0']=acc(colours,'B','VEC4',True)
        assert len(p)<65535
        prim.append({'attributes':attrs,'material':int(m),'indices':acc(tri.flatten(),'H','SCALAR')})
        verts+=len(p);faces+=len(tri);calls+=1
        coords.extend(p+origin[name])
        print(name,materials[m]['name'],len(tri))
while len(buf)%4:buf.append(0)
doc['images']=[];doc['textures']=[]
for idx,(name,tex) in enumerate(textures):
    while len(buf)%4:buf.append(0)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':len(tex)})
    doc['images'].append({'name':name,'mimeType':'image/jpeg','bufferView':len(doc['bufferViews'])-1})
    doc['textures'].append({'source':idx})
    buf.extend(tex)
while len(buf)%4:buf.append(0)
doc['buffers']=[{'byteLength':len(buf)}]
metadata=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
metadata+=b' '*(-len(metadata)%4)
with open('fuel.glb','wb') as out:
    out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
    out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
print(verts,'vertices',faces,'triangles',calls,'primitives')
print(np.min(coords,axis=0),np.max(coords,axis=0),np.ptp(coords,axis=0))
