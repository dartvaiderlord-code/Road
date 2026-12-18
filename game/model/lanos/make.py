"""Rebuild the original Lanos T100 model in metres, +Y up, -Z forward.

Requires Python, NumPy, SciPy and Pillow. Run python make.py in this directory.
Optional Blender preview: blender -b --python studio.py
Reference photographs, attributions and controls are listed in README.md.
"""
import numpy as np, json, struct, random, math
from math import *
from finish import paint_uv,install_finish,surface_tangents,lamp_atlas,rear_atlas
paint_coords=[]
band="side"
from collections import defaultdict
V=lambda *args:np.array(args,float)
X,Y,Z=np.eye(3); O=V(0,0,0)
def unit(v):return v/max(np.linalg.norm(v),1e-10)
def rgb(code):return np.array([int(code[i:i+2],16)/255 for i in [0,2,4]])**2.2
random.seed(1719)
mats=[]
def mat(name,c,m=.0,r=.5,e=None,alpha=1):
    mtl={'name':name,'pbrMetallicRoughness':{'baseColorFactor':[*rgb(c),alpha],'metallicFactor':m,'roughnessFactor':r},'doubleSided':True}
    if alpha<1:mtl['alphaMode']='BLEND'
    if e:mtl['emissiveFactor']=list(rgb(e))
    mats.append(mtl)
    return len(mats)-1
paint=mat('Paint','d6cbb6',.51,.215)
trim=mat('Trim','212226',0,.52)
rub=mat('Rubber','141414',.05,.74)
black=mat('Recess','08090b',.02,.92)
chrome=mat('Chrome','dfdedd',.96,.21)
pressed=mat('Pressed steel','92928c',.48,.49)
vents=mat('Stamped vents','92928c',.48,.49)
metal=mat('Alloy','a7aaad',.74,.34)
mud=mat('RoadDust','705b46',.03,.96)
glass=mat('Glass','354355',.36,.16,None,.49)
rearwindow=mat('Backlight','657779',.07,.091,None,.415)
filament=mat('Heater trace','625447',.14,.42,None,.52)
ws=mat('Windshield','4f6270',.18,.18,None,.2)
tail=mat('Tail','d00610',.33,.183,'670007')
brake=mat('Brake','e30614',.31,.169,'c90807')
orange=mat('Indicator','ffab16',.34,.154,'d96504')
beam=mat('Beam','ffeed2',.5,.18,'fee3a7')
white=mat('Plate','e7e5df',.05,.45)
cloth=mat('Upholstery','303033',0,.86)
dark=mat('DarkAlloy','343537',.67,.43)
backlight=mat('Cluster','ffeac0',0,.35,'ffc279')
reverse=mat('Reverse','fafbff',.30,.191,'92949a')
light_uv={m:[] for m in [tail,brake,beam,orange,reverse]}
geos=defaultdict(lambda:defaultdict(lambda:[[],[],[],[]]))
offsets={'Saloon':O}
node='Saloon'; offset=O
def group(name,at=O):
    global node,offset
    node=name;offset=at; offsets[name]=at
def geom(a,p,f,col=None,n=None):
    if a==paint: paint_coords.extend(paint_uv(p,band))
    if a in light_uv:
        q=np.array(p)[:,:2]
        bounds=np.ptp(q,axis=0)
        if max(bounds)>.011:
            uv=.054+.892*(q-q.min(axis=0))/np.maximum(.001,bounds)
        else:
            uv=np.full_like(q,.5)
        light_uv[a].extend(uv)
    verts,faces,cols,norms=geos[node][a]
    faces.extend(np.asarray(f)+len(verts))
    verts.extend(np.asarray(p)-offset)
    cols.extend(np.broadcast_to(1. if col is None else col,(len(p),3)))
    if n is None:n=np.zeros((len(p),3))
    norms.extend(n)
def quad(a,b,c,d,e,tone=None):
    geom(a,[b,c,d,e],[[0,1,2],[0,2,3]],tone)
def poly(a,p,tone=None):
    geom(a,p,[[0,i,i+1] for i in range(1,len(p)-1)],tone)
def grid(a,p,wrap=False,col=None):
    p=np.asarray(p)
    h,w,_=p.shape
    f=[]
    for i in range(h-1):
        for j in range(w if wrap else w-1):
            k=i*w+j;l=i*w+(j+1)%w; f.extend([(k,l,l+w),(k,l+w,k+w)])
    geom(a,p.reshape((-1,3)),f,None if col is None else np.asarray(col).reshape(-1,3))
def basis(axis):
    n=unit(axis)
    u=unit(np.cross(n,Z if abs(n[2])<.95 else Y))
    return u,np.cross(n,u)
def rev(a,center,axis,pr,N=32,cap=False,col=None,theta=0):
    axis=unit(axis);u,v=basis(axis)
    ang=np.arange(N)*tau/N+theta
    circ=np.outer(np.cos(ang),u)+np.outer(np.sin(ang),v)
    p=[center+axis*d+r*circ for d,r in pr]
    grid(a,p,True,None if col is None else np.array([np.tile(c,(N,1)) for c in col]))
    if cap:
        poly(a,p[0][::-1]);poly(a,p[-1])
def cyl(a,p,q,r,N=12,cap=True):
    p,q=np.asarray(p),np.asarray(q)
    rev(a,p,q-p,[(0,r),(np.linalg.norm(q-p),r)],N,cap)
def line(a,points,r=.006,n=6):
    for p,q in zip(points,points[1:]):cyl(a,p,q,r,n,False)
def block(a,c,size,b=.0,axes=(X,Y,Z),tone=None):
    # cuboid with flat bevel strips and trimmed corners
    C=np.asarray(c);v=np.asarray(size)*.5
    b=min(b,min(v)*.9)
    p=np.asarray(axes)
    for i in range(3):
        j=(i+1)%3;k=(i+2)%3
        for s in [-1,1]:
            q=C+s*v[i]*p[i];u=p[j]*(v[j]-b);w=p[k]*(v[k]-b)*s
            quad(a,q-u-w,q+u-w,q+u+w,q-u+w,tone)
            if b:
                for t in [-1,1]:
                    d=p[i]*s;f=p[j]*t;g=s*t*p[k]*(v[k]-b)
                    h=C+(v[i]-b)*d+(v[j]-b)*f
                    quad(a,h+b*d-g,h+b*f-g,h+b*f+g,h+b*d+g,tone)
                    if i==0:
                        for m in (-1,1):
                            corner=h+g*m
                            poly(a,[corner+b*d,corner+b*f,corner+unit(g)*b*m],tone)
from scipy.interpolate import PchipInterpolator, CubicSpline
from functools import lru_cache
def func(p):
    z,y=np.array(p).T
    f=PchipInterpolator(z,y)
    return lambda t:float(f(min(max(z[0],t),z[-1])))
def smooth(pts,N=5,loop=False):
    arr=np.array(pts)
    if loop:arr=np.vstack([arr,arr[:1]])
    x=np.arange(len(arr))
    return CubicSpline(x,arr,bc_type='periodic' if loop else 'natural')(np.linspace(0,len(arr)-1,(len(arr)-1)*N+1))
def line2(a,pts,r=.005,N=5,sides=6,loop=False):
    sides=min(5,sides)
    if r<.006:sides=min(4,sides)
    if r<.002:sides=min(3,sides)
    if len(pts)>7:N=min(2,N)
    if len(pts)>22:N=1
    pts=smooth(pts,N,loop)
    tx=[unit(t) for t in np.gradient(pts,axis=0)]
    U,VV=basis(tx[0]); rings=[]
    for i,x in enumerate(pts):
        VV=unit(np.cross(tx[i],U)); U=unit(np.cross(VV,tx[i]))
        rings.append([x+r*(U*cos(th)+VV*sin(th)) for th in np.arange(sides)*tau/sides])
    grid(a,rings,True)
def sph(a,c,dim,axes=(X,Y,Z),N=20,M=10,p=.94,tone=None,seat_detail=False):
    # The outer panels and instruments have their own construction paths.
    # Give near-camera upholstery enough sections across each rounded shoulder.
    if not seat_detail:
        N=min(16,N);M=min(8,M)
    f=lambda t:copysign(abs(t)**p,t)
    g=[[np.asarray(c)+sum((l*m*n for l,m,n in zip(dim,[f(cos(t)*cos(h)),f(sin(h)),f(sin(t)*cos(h))],axes)),O) for t in np.arange(N)*tau/N] for h in np.linspace(-pi/2,pi/2,M+1)]
    grid(a,g,True,None if tone is None else np.full((M+1,N,3),tone))
def surface(a,f,pts,N=4,bulge=.0,center=None,tone=None):
    # Curved polygon represented as a polar set of rings on the target panel.
    P=smooth(pts,N,True)[:-1]
    center=np.mean(P,axis=0) if center is None else np.array(center)
    g=[[f(*(center+(p-center)*t),bulge*(1-t*t)) for p in P] for t in [0,.28,.56,.81,.964,1]]
    grid(a,g,True,None if tone is None else np.full((len(g),len(P),3),tone))
def ellipse(cx,cy,rx,ry,p=1,n=14):
    f=lambda t:copysign(abs(t)**p,t)
    return [(cx+rx*f(cos(a)),cy+ry*f(sin(a))) for a in np.arange(n)*tau/n]
def outline(a,f,pts,r=.005,N=3):
    line2(a,[f(x,y,0) for x,y in pts],r,N,6,True)
def ease(v):
    v=max(0,min(1,v))
    return v*v*(3-2*v)
# Body loft. Stations in longitudinal, vertical and horizontal sections.
endx={-1:-1.715,1:1.72}
H=func([(-1.715,.736),(-1.623,.759),(-1.43,.796),(-1.19,.829),(-.945,.849),(-.55,.853),(-.23,.86),(.36,.866),(.84,.88),(1.15,.894),(1.46,.908),(1.63,.917),(1.72,.912)])
# A rolled rocker, full door skin, recessed bodyside and elliptical crown of the shoulder.
skin=func([(.175,.733),(.201,.756),(.222,.766),(.236,.776),(.248,.774),(.255,.775),(.279,.781),(.348,.797),(.406,.806),(.443,.811),(.462,.813),(.474,.814),(.491,.814),(.519,.813),(.545,.814),(.586,.819),(.649,.829),(.701,.832),(.745,.827),(.788,.817),(.812,.809),(.838,.798),(.86,.784),(.892,.769),(.922,.741)])
Xprofile=func([(.175,.755),(.206,.788),(.235,.792),(.246,.789),(.264,.797),(.406,.826),(.57,.837),(.701,.839),(.754,.833),(.8,.82),(.85,.802),(.914,.778)])
flare=func([(0,-.006),(.76,-.003),(1.21,.002),(1.48,-.005),(1.63,-.018),(1.7,-.022),(1.72,-.022)])
bumpR=func([(.176,1.951),(.191,1.986),(.211,2.011),(.234,2.033),(.247,2.038),(.256,2.035),(.269,2.034),(.289,2.044),(.322,2.065),(.369,2.078),(.399,2.077),(.429,2.068),(.451,2.053),(.47,2.031),(.486,2.004),(.497,1.979),(.505,1.969),(.509,1.968),(.514,1.972),(.527,1.989),(.552,1.997),(.638,2.008),(.709,2.009),(.781,2.006),(.847,2.001),(.892,1.991),(.917,1.979),(.934,1.959)])
bumpF=func([(.174,2.11),(.19,2.143),(.21,2.144),(.231,2.122),(.261,2.126),(.336,2.13),(.36,2.145),(.409,2.157),(.468,2.15),(.505,2.116),(.517,2.088),(.534,2.094),(.592,2.083),(.685,2.044),(.712,2.006),(.755,1.951)])
def roll(delta,amt):
    if delta<0:return amt
    if delta>=amt:return 0
    return amt*(1-sqrt(1-(1-delta/amt)**2))
def edge_lift(u,h):
    return (.027*u**4-.007*(1-u*u))*exp(-((h-.509)/.129)**2)
def fascia(z,h):
    return ease((z-1.42)/.26)*(.009*ease((.518-h)/.17)*ease((h-.178)/.129)-.028*ease((.334-h)/.149))
def side(s,z,h,off=0):
    # All panel borders and every trim attachment evaluate the same loft.
    a=abs(z)
    trans=ease((1.69-a)/.76)
    breadth=Xprofile(h)*(1-trans)+skin(h)*trans
    fl=exp(-((a-1.26)/.355)**2)
    shoulderH=H(z)-.085
    crown=.010*fl*exp(-((h-shoulderH)/.118)**2)*ease((1.69-a)/.19)
    muscle=.0085*exp(-((hypot(a-1.26,h-.286)-.398)/.083)**2)*ease((1.69-a)/.16)
    # Concavity at the lower swage, convex pressed centres of the two doors.
    door=.0054*(exp(-((z+.358)/.391)**2)+exp(-((z-.605)/.319)**2))*exp(-((h-.603)/.254)**2)
    depression=.0042*exp(-((h-.532-.018*z)/.059)**2)*ease((1.3-a)/.48)
    shoulder=.0028*exp(-((h-shoulderH)/.031)**2)*ease((1.64-a)/.37)
    rocker=.0042*exp(-((h-.236)/.014)**2)*ease((1.23-a)/.46)
    radial=.042*ease((a-.914)/.759)+.022*fl*ease((1.69-a)/.16)
    x=breadth+flare(a)+fascia(z,h)+off-roll(H(z)-h,radial)
    x+=crown+muscle+door-depression+shoulder+rocker
    elev=h+.023*ease((.288-h)/.112)*ease((z-1.58)/.14)+edge_lift(1,h)*ease((z-1.43)/.29)+.019*ease((z-1.56)/.15)*ease((.342-h)/.148)
    return V(s*x,elev,z)

def upper(s,u):
    return (.944-.012*u*u-.020*u**6) if s>0 else (.701+.035*u*u)
def end(s,u,h,o=0):
    # u is a normalized lateral location in the cross section, z is curved about the car
    bend=(.055-.013*u*u) if s>0 else (.047-.005*u*u)
    o-=roll(upper(s,u)-h,bend)
    x=u*(Xprofile(h)+flare(abs(endx[s]))+fascia(endx[s],h)+.029*(1-u*u))
    t=sqrt(max(0,1-u*u))
    base=abs(endx[s])
    d=(bumpR if s>0 else bumpF)(h)-base
    z=base+d*(t+.185*u*u*t)
    if s>0:
        # Rounded outlet clearance at the bottom of the pressed rear bumper
        notch=(x+.493)/.065
        if abs(notch)<1 and h<.302:
            h+=.028*(1-notch*notch)**1.55*ease((.302-h)/.122)
        # Stamped rectangular plate recess, continuous with the deck panel.
        # Radius around the four corners, then the return to a near-flat back.
        dx=abs(x)-.304
        dy=abs(h-.664)-.089
        rr=hypot(max(0,dx),max(0,dy))+min(0,max(dx,dy))-.034
        inset=ease((.012-rr)/.046)
        z=z*(1-inset)+inset*(1.949-.012*x*x+.016*(h-.66))
    if s>0:
        h+=.023*ease((.288-h)/.112)+edge_lift(u,h)+.019*u**8*ease((.342-h)/.148)
    return V(x+u*o,h,s*(z+o*t))
def rim(s,u):return end(s,u,upper(s,u))
def arch(z,r=.335):
    return [(z-r,.179),(z-r,.287)]+[(z-r*cos(a),.287+r*sin(a)) for a in np.linspace(0,pi,42)[1:-1]]+[(z+r,.287),(z+r,.179)]
limits=[(-1.715,.179),(-1.678,.179),(-1.634,.179)]+arch(-1.26)+[(z,.179) for z in np.linspace(-.91,.91,34)]+arch(1.26)+[(1.631,.179),(1.672,.179),(1.72,.179)]
for s in [-1,1]:
    band="side"
    # side panels
    sections=[];colors=[]
    for z,b in limits:
        top=H(z)
        control=[.202,.224,.236,.244,.254,.273,.303,.357,.407,.447,.475,.492,.518,.55,.586,.62,.65,.685,.705,.725,.75,.774,.798,.818,.838,.858,.88]
        levels=sorted([b]+[max(min(top-.0008,h),b+.0001*i) for i,h in enumerate(control,1)]+[top-d for d in [.039,.024,.016,.009,.003,.0004,0.]])
        sections.append([side(s,z,h) for h in levels])
        colors.append([[1-max(0,.27-max(0,h-.19)*1.17)*ease((1.68-abs(z))/.28)]*3 for h in levels])
    grid(paint,sections,col=colors)
    for zc in [-1.26,1.26]:
        rings=[]
        for r,d in [(.335,-.037),(.334,-.009),(.335,.0015),(.337,.0038),(.34,.0052),(.345,.0057),(.353,.005),(.364,.0032),(.375,.0011),(.385,-.0001)]:
            rings.append([side(s,z,h,d) for z,h in arch(zc,r)])
        grid(paint,rings)
        inside=np.asarray(rings[0]).copy(); inside[:,0]=.53*s
        grid(black,[rings[0],inside]);poly(black,inside)
        def flap(u,t,depth=0):
            x=.712+u*(.091+.007*t)
            h=.086+.021*abs(u)**4+t*(.193-.021*abs(u)**4)
            return V(s*x,h,zc+.342+.008*u*u+.025*(1-t)**2+depth)
        edge=np.linspace(-1,1,13)
        for q in [-.008,.002]:
            grid(rub,[[flap(u,t,q) for u in edge] for t in np.linspace(0,1,7)])
        for k in [-1,1]:
            grid(trim,[[flap(k,t,q) for q in [-.008,.002]] for t in np.linspace(0,1,7)])
        grid(trim,[[flap(u,0,q) for u in edge] for q in [-.008,.002]])
        line2(trim,[flap(u,.047,.003) for u in edge],.0023,1)
        for u in np.linspace(-.8,.8,7):
            line2(trim,[flap(u,t,.0031) for t in np.linspace(.11,.64,5)],.0021,2)

    # The rocker is formed from painted sheet metal and follows both doors.
    grid(paint,[[side(s,z,h,depth) for h,depth in [(.179,-.003),(.19,.008),(.201,.011),(.216,.009),(.225,.005),(.233,-.0004)]] for z in np.linspace(-.921,.921,32)])
    # Earth caught on rubber instead of detached flat flecks
    for axle in [-1.26,1.26]:
        for i in range(8):
            pos=V(s*random.uniform(.653,.797),random.uniform(.112,.198),axle+.366)
            sph(mud,pos,[random.uniform(.0015,.004),random.uniform(.002,.005),.0014],N=6,M=4,p=.92,tone=random.uniform(.38,.82))
    # Arch liner fasteners, wheel-flap rivets and folded edge
    for zc in [-1.26,1.26]:
        for theta in np.linspace(.22,pi-.22,6):
            zz=zc+.334*cos(theta)
            hh=.287+.334*sin(theta)
            radial=Z*cos(theta)+Y*sin(theta)
            ctr=side(s,zz,hh,-.015)
            cyl(trim,ctr+radial*.002,ctr-radial*.005,.007,8)
            cyl(metal,ctr-radial*.005,ctr-radial*.007,.0036,6)
        for k in [-1,1]:
            q=V(s*(.718+k*.067),.224,zc+.35)
            cyl(dark,q,q+Z*.009,.007,10)
            cyl(metal,q+Z*.009,q+Z*.011,.0046,6)
        line2(trim,[side(s,z,h,-.018) for z,h in arch(zc,.334)],.0046,1,5)
    # Uninterrupted painted door skins with no protector mouldings.
    # Door returns. Narrow rubber gap, rounded painted lip on both sides.
    outer=[(-.803,.854),(-.835,.804),(-.852,.735),(-.854,.655),(-.85,.56),(-.84,.468),(-.83,.354),(-.816,.287),(-.793,.262),(-.724,.255),(-.54,.254),(-.25,.253),(.077,.253),(.363,.255),(.63,.258),(.758,.261),(.806,.273),(.82,.321),(.832,.407),(.858,.492),(.928,.581),(1.002,.686),(1.053,.789),(1.076,.889)]
    shut=[(.112,.865),(.092,.817),(.084,.758),(.08,.674),(.08,.6),(.089,.518),(.087,.45),(.081,.367),(.073,.306),(.067,.253)]
    for seam in [outer,shut]:
        e=smooth(seam,3)
        dz,dh=np.gradient(e,axis=0).T
        dl=np.hypot(dz,dh)
        edge=np.column_stack((-dh/dl,dz/dl))
        def lips(off,depth):
            return [side(s,z,h,depth) for z,h in e+edge*off]
        grid(trim,[lips(-.00145,.00183),lips(.00145,.00183)])
        for k in (-1,1):
            grid(paint,[lips(k*.00144,.00122),lips(k*.00227,.00132),lips(k*.00342,.00109),lips(k*.0056,-.00029)])
    # Door pull recesses and flush levers with a curved underside.
    for z,h in [(-.137,.755),(.774,.772)]:
        def dish(z,h,d):return side(s,z,h,d)
        surround=ellipse(z,h,.084,.041,.737,20)
        surface(rub,lambda z,h,d:dish(z,h,d+.0021),surround,2,.0028)
        outline(trim,lambda z,h,d:dish(z,h,.003),surround,.0024,2)
        bow=[(-.082,.006),(-.073,.028),(-.043,.034),(.036,.034),(.074,.027),(.081,.009),(.073,-.003),(.033,-.006),(-.031,-.006),(-.074,-.005)]
        profile=smooth(bow,3,True)[:-1]
        def grip(v,t):
            x,y=v
            return side(s,z+x*t,h+.014+(y-.014)*t,.008+.009*(1-t*t))
        grid(trim,[[grip(v,t) for v in profile] for t in (0,.52,.78,.942,1)],True)
        grid(trim,[[grip(v,1) for v in profile],[side(s,z+x,h+y,.001) for x,y in profile]],True)
        line2(black,[side(s,z+q,h-.007,.007) for q in np.linspace(-.071,.071,7)],.00172,1)
        if z<0:
            c=side(s,z+.052,h+.011,.0146)
            cyl(chrome,c-s*X*.003,c+s*X*.002,.0072,16)
            cyl(dark,c+s*X*.002,c+s*X*.0026,.0051,12)
            block(black,c+s*X*.0031,[.001,.008,.0016])


    c=side(s,-1.053,.718)
    sph(trim,c,[.012,.022,.038],p=.76)
    sph(orange,c+X*s*.007,[.013,.018,.034],p=.84)
    if s>0:
        line2(trim,[side(s,z,h,.0017) for z,h in ellipse(1.34,.752,.103,.084,.631,22)],.00151,3,5,True)
    band="end"
    # ends
    levels=[.18,.19,.21,.23,.247,.26,.282,.31,.343,.364,.396,.428,.451,.48,.496,.505,.514,.524,.536,.556,.569,.581,.6,.631,.669]
    if s>0:
        levels.extend([.218,.234,.241,.255,.261,.269,.279,.289,.321,.379,.399,.442,.465,.47,.486,.497,.501,.509,.527,.533,.543,.552,.562,.619,.712,.731,.739,.748,.758,.766,.772,.781,.788,.794,.809,.831,.856,.873])
        levels=sorted(set(levels))
    if s<0:levels=sorted(set(levels+[.202,.217,.255,.325,.378,.42,.462,.488,.509,.515,.566,.645,.661]))
    angles=np.linspace(-pi/2,pi/2,61)
    us=np.unique(np.r_[np.sin(angles),np.linspace(-.51,.51,15)])
    if s>0:
        dense=np.linspace(.345,.421,10)
        notch=np.linspace(.505,.727,15)
        us=np.unique(np.round(np.r_[us,dense,-dense,-notch],7))
    # Do not let the first sample around the rolled lip double back over its
    # last vertical station. Such folds interrupt grazing highlights.
    assert min(upper(s,u)-.029 for u in us)>levels[-1]
    ends=[[end(s,u,h) for u in us] for h in levels]+[[end(s,u,upper(s,u)-d) for u in us] for d in [.029,.024,.017,.011,.006,.002,.00035,0]]
    grid(paint,ends)
    # Close the bumper ends at the outboard sill return
    for d in [-1,1]:
        grid(trim,[[side(d,z,h,-.005) for z in np.linspace(endx[s],1.61*s,6)] for h in [.192,.211]])
    # wrap-around bumper joint
    joint=.509 if s>0 else .515
    # A narrow, single panel break follows the split below the lamps.
    if s>0:
        for k in (-1,1):
            line2(trim,[end(s,k*sin(t),joint,.0011) for t in np.linspace(.648,pi/2,34)],.0015,1)
    else:
        line2(trim,[end(s,sin(t),joint,.0014) for t in np.linspace(-pi/2,pi/2,65)],.00146,1)
    for k in [-1,1]:
        line2(trim,[side(k,s*z,h,off) for z,h,off in [(1.499,joint-.031,.009),(1.524,joint-.008,.005),(1.555,joint,.002),(1.618,joint,.002),(1.72,joint,.0013)]],.00151)
# Pressed floor, front support, rear beam, tank, spring seats and spare-wheel recess.
underseal=mat('Underseal','2b2725',.19,.74)
steel=mat('Weathered steel','887e71',.76,.49)
oxide=mat('Heat tint','685346',.64,.53)
block(underseal,[0,.262,-.153],[1.281,.118,3.456],.052)
block(black,[0,.292,1.665],[1.283,.122,.495],.048)
block(underseal,[0,.198,-1.262],[.74,.123,.664],.038)
sph(dark,[0,.177,-1.19],[.293,.056,.197],N=16,M=10,p=.52)
for x in np.linspace(-.24,.24,10):
    block(dark,[x,.122,-1.207],[.012,.013,.26],.005)
# Folded returns of the shell below the bumper. The outlet has a pressed notch.
for s in [-1,1]:
    border=np.array([end(s,u,.18) for u in us])
    c=border.copy()
    c[:,2]-=s*.119
    c[:,1]+=.019
    c[:,0]*=.954
    grid(underseal,[border,c])
    grid(black,[c,c+.065*Y])
    line2(underseal,border,.004,1,5)
for s in [-1,1]:
    block(underseal,[s*.651,.228,-.013],[.176,.068,1.932],.026)
    block(dark,[s*.694,.195,-.009],[.025,.028,1.751],.006)
    block(black,[s*.591,.25,1.634],[.132,.076,.52],.019)
    for x in [.193,.232,.36,.484]:
        block(underseal,[s*x,.201,-.16],[.029,.025,1.172],.011)
    for z in np.linspace(-.835,.865,7):
        c=V(s*.64,.19,z)
        cyl(rub,c+Y*.006,c-Y*.004,.015,8)
    for z in [-1.26,1.26]:
        # suspension parts are fixed to the chassis in this visual mesh
        arm=V(s*.51,.216,z)
        cyl(dark,arm-.147*X*s,arm+.131*X*s,.033,12)
        cyl(dark,arm,arm+.278*Y,.034,12)
        cyl(steel,arm+.244*Y,arm+.362*Y,.014,12)
        cyl(dark,arm+.061*Y,arm+.081*Y,.071,16)
        pts=[arm+Y*(.089+.191*t)+V(.056*cos(t*10*pi),0,.056*sin(t*10*pi)) for t in np.linspace(0,1,45)]
        line2(trim,pts,.0075,1,5)
        for t in [-1,1]:
            cyl(dark,arm+X*.043*s,arm-X*.146*s+Z*.18*t,.024,10)
    p=V(s*.472,.197,1.071)
    cyl(underseal,p-Z*.201,p+Z*.207,.028,10)
    cyl(steel,p-Z*.201-X*.023,p-Z*.201+X*.024,.037,10)
# Rear twist beam, fuel tank and steel retaining straps
block(dark,[0,.184,1.074],[1.042,.059,.059],.015)
sph(underseal,V(.134,.208,.677),[.443,.061,.302],N=16,M=8,p=.43)
for x in [-.142,.374]:
    block(dark,[x,.149,.691],[.033,.013,.515],.005)
    for z in [.424,.943]:
        cyl(steel,[x,.154,z],[x,.14,z],.007,6)
rev(underseal,V(.034,.151,1.572),Y,[(0,.261),(.012,.316),(.061,.337),(.085,.344)],36,True)
for r in [.132,.208,.252]:
    rev(dark,V(.034,.151,1.572),Y,[(-.001,r-.005),(-.005,r),(-.001,r+.005)],32)
cyl(black,[.034,.146,1.572],[.034,.155,1.572],.033,16)
# Exhaust line, shield, oval rolled muffler with crimped ends and suspension hooks.
def tubing(m,points,r,n=10):
    cf=smooth(points,3)
    tangents=[unit(t) for t in np.gradient(cf,axis=0)]
    U,W=basis(tangents[0])
    rings=[]
    for p,t in zip(cf,tangents):
        W=unit(np.cross(t,U));U=unit(np.cross(W,t))
        rings.append([p+r*(U*cos(th)+W*sin(th)) for th in np.arange(n)*tau/n])
    grid(m,rings,True)
tubing(steel,[(0,.177,-1.13),(-.12,.166,-.871),(-.073,.164,-.535),(-.082,.159,-.311),(-.083,.165,.247),(-.268,.161,.39),(-.374,.169,.65),(-.351,.18,.852),(-.344,.26,1.06),(-.402,.235,1.26),(-.417,.201,1.476)],.021,12)
rev(steel,V(-.083,.165,-.271),Z,[(-.18,.023),(-.132,.054),(-.121,.057),(.18,.057),(.192,.049),(.247,.021)],18)
for z in [-.405,-.091]:
    cyl(oxide,[-.083,.165,z-.008],[-.083,.165,z+.008],.059,16)
# Longitudinal heat shield
grid(steel,[[V(-.421+.153*cos(t),.223+.055*sin(t),z) for t in np.linspace(.0,pi,15)] for z in [1.298,1.568,1.888]])
ex=V(-.424,.186,1.602)
def ovalCan(m,profile,caps=False):
    a=np.linspace(0,tau,25)[:-1]
    tube=[[ex+Z*z+w*V(.125*cos(t),.077*sin(t),0) for t in a] for z,w in profile]
    grid(m,tube,True)
    if caps:
        poly(m,tube[0]);poly(m,tube[-1])
ovalCan(steel,[(-.238,.86),(-.225,1.),(.202,1.),(.214,.914)],True)
for z in [-.225,.202]:
    ovalCan(oxide,[(z-.009,.995),(z-.005,1.039),(z,1.042),(z+.006,.999)])
    ovalCan(dark,[(z-.024,.999),(z-.022,1.011),(z-.02,1.011),(z-.018,.999)])
for z in [-.139,.121]:
    ovalCan(dark,[(z-.015,1.002),(z-.012,1.022),(z+.013,1.022),(z+.015,1.002)])
    tubing(steel,[ex+V(.117,0,z),ex+V(.142,.017,z),ex+V(.153,.069,z)],.006,8)
    cyl(rub,ex+V(.147,.063,z),ex+V(.152,.1,z),.016,10)
# The outer pipe exits the rear valance through a physical notch.
tubing(oxide,[ex+Z*.193,V(-.446,.188,1.85),V(-.469,.18,1.862),V(-.484,.186,1.89)],.028,20)
tip=V(-.493,.184,1.967)
exaxis=unit(V(-.071,-.073,1))
for m,profile,tones in [
    (steel,[(-.119,.028),(-.091,.031),(-.086,.034),(-.07,.034),(-.064,.035),(-.011,.035),(-.004,.036)], [.41,.48,.44,.53,.73,.77,.84]),
    (oxide,[(-.093,.031),(-.092,.034),(-.088,.035),(-.085,.033)], [.53,.66,.82,.59]),
    (metal,[(-.005,.0357),(-.003,.0361),(0,.035),(0,.033),(-.003,.032)], [.69,.84,1.,.48,.36]),
    (dark,[(-.003,.032),(-.007,.0318),(-.019,.0317),(-.05,.031),(-.077,.029)], [.54,.31,.16,.098,.035])]:
    rev(m,tip,exaxis,[(z,r*.881) for z,r in profile],40,col=[[v]*3 for v in tones])
cyl(black,tip-exaxis*.051,tip-exaxis*.049,.026,32)
for i in range(23):
    theta=tau*i/23
    v=V(cos(theta),sin(theta),.033*cos(theta)+.099*sin(theta))
    c=tip-exaxis*.014+v*.031
    poly(oxide,[c-.017*exaxis,c-.003*X,c+.007*exaxis],.6)
# Lower valance clips and tow loop, mostly visible from a low camera.
for x in [-.295,-.109,.109,.295]:
    p=V(x,.201,1.887-.235*x*x)
    cyl(black,p+Y*.015,p-Y*.001,.012,10)
    cyl(steel,p-Y*.001,p-Y*.002,.007,6)
line2(dark,[V(.486+x,.165+h,1.812) for x,h in ellipse(0,0,.043,.039,.86,18)],.009,2,5,True)
block(underseal,[.486,.214,1.785],[.123,.042,.129],.012)
band="top"
# Cabin control curves
def roof(u,k):
    z=(-.426+.124*u*u)*(1-k)+(.886-.121*(.32*u*u+.68*u**8))*k
    x=u*(.597+.042*sin(pi*k))
    y=1.352+.083*(sin(pi*k)**.94)-.025*k-(.041+.024*abs(u)**4)*u*u
    y+=(.021*(u**2-u**10)+.033*u**6)*k**3
    return V(x,y,z)
def cowl(s,u):
    z=(-1.145+.186*u*u) if s<0 else (1.48-.136*(.87*u*u+.13*u**8))
    x=u*side(1,z,H(z))[0]
    y=.856*(1-u*u)+H(z)*u*u if s<0 else .964+(.0+H(z)-.964)*u**10
    return V(x,y,z)
def wind(s,u,k,off=0):
    p=cowl(s,u)*(1-k)+roof(u,.0 if s<0 else 1.)*k
    p+=(V(.032*u,.034,-.044) if s<0 else V(.012*u,.013,.014))*sin(pi*k)
    return p+V(.34*u,.67,.7*s)*off
def deck(s,u,t):
    p=rim(s,u)*(1-t)+cowl(s,u)*t
    p[1]+=(.026 if s<0 else .003)*sin(pi*t)*(1-u*u)
    c=cowl(s,1)
    z=(1-t)*endx[s]+t*c[2]
    p[1]+=u**6*(H(z)-(1-t)*H(endx[s])-t*H(c[2]))
    p[0]+=u**7*(side(1,z,H(z))[0]-(1-t)*rim(s,1)[0]-t*c[0])
    if s<0:
        # Dome of the bonnet, two shallow pressed beads and the wing shoulder.
        a=abs(u)
        crown=.0097*(1-u*u)+.0075*exp(-((a-.544-.103*t)/.17)**2)
        trough=-.0043*exp(-((a-.718-.115*t)/.058)**2)
        wing=.0098*exp(-((a-.849)/.105)**2)
        p[1]+=(crown+trough+wing)*(1-a**12)*sin(pi*t)**.86
        p[1]+=.014*(1-u*u)*sin(pi*t)*(.68-t)
    # ease the trunk's rounded transitions into the shoulder of each rear wing
    if s>0:
        p[1]+=.009*(1-u*u)*sin(pi*t)
    return p
uvals=np.sin(np.linspace(-pi/2,pi/2,45))
kvals=np.linspace(0,1,23)
grid(paint,[[roof(u,k) for u in uvals] for k in kvals])
grid(cloth,[[roof(u,k)-Y*.023 for u in np.linspace(-1,1,16)] for k in np.linspace(0,1,9)])
for s in [-1,1]:
    grid(paint,[[deck(s,u,t) for u in np.sin(np.linspace(-pi/2,pi/2,57))] for t in np.linspace(0,1,16 if s<0 else 12)])
    def aperture_uv(u,t):
        if s>0:
            # Rounded trapezoid. Map only the corners of the four-sided
            # patch into quarter circles. Both adjacent edges share the
            # same point and tangent where they meet.
            a=max(0.,(abs(u)-.875)/.125)
            b=max(0.,(abs(2*t-1)-.752)/.248)
            uu=u-copysign(.125*a*(1-sqrt(max(0,1-.5*b*b))),u)
            tt=t-copysign(.124*b*(1-sqrt(max(0,1-.5*a*a))),t-.5)
            return uu*(.91-.022*tt),.045+.896*tt
        r=(1-abs(u))/.136
        inset=.061*(1-sqrt(max(0,1-(1-r)**2))) if r<1 else 0
        return u*.955*(1-.021*(abs(t-.5)*2)**9),t*.963+.014+inset*(1-2*t)
    def aperture(u,t):
        return wind(s,*aperture_uv(u,t))
    gu=np.sin(np.linspace(-pi/2,pi/2,95)) if s>0 else uvals
    gt=(np.sin(np.linspace(-pi/2,pi/2,53))+1)*.5 if s>0 else kvals
    grid(ws if s<0 else rearwindow,[[aperture(u,t) for u in gu] for t in gt])
    # Bonded glazing. Black ceramic band, graduated frit dots and dual edge seals.
    vec=V(0,.71,.704*s) if s<0 else V(0,.84,.53)
    for k in [-1,1]:
        sidepoints=np.linspace(0,1,24) if s<0 else gt
        grid(black,[[aperture(k*u,t)+vec*.0019 for t in sidepoints] for u in [1,.963 if s<0 else .969]])
        line2(rub,[aperture(k*.991,t)+vec*(.009 if s<0 else .004) for t in sidepoints],.0037,1)
        for r in [0,1]:
            u=k*(.958-r*.006)
            rad=.0021-r*.00055
            for t in np.linspace(.064,.93,76):
                p=aperture(u,t)+vec*.0021
                v=unit(aperture(u,t+.001)-aperture(u,t))*rad
                w=unit(aperture(u+.001,t)-aperture(u,t))*rad
                quad(black,p+v,p+w,p-v,p-w)
    for t in [0,1]:
        dt=1 if t==0 else -1
        grid(black,[[aperture(u,q)+vec*.002 for u in gu] for q in [t,t+.031*dt]])
        line2(rub,[aperture(u,t+.011*dt)+vec*(.0085 if s<0 else .004) for u in gu],.003,2)
        for r in [0,1]:
            rad=.0022-r*.00051
            h=t+dt*(.036+.006*r)
            for u in np.linspace(-.949,.949,164):
                p=aperture(u,h)+vec*.0022
                v=unit(aperture(u,h+.001)-aperture(u,h))*rad
                w=unit(aperture(u+.001,h)-aperture(u,h))*rad
                quad(black,p+v,p+w,p-v,p-w)
    def reveal(u,t,q):
        # Recessed seal with a smooth painted return all around the glass.
        x,h=aperture_uv(u,t)
        p=wind(s,u+(x-u)*q,t+(h-t)*q)
        if s>0:p+=vec*(.00185*sin(pi*q)**2-.0023*q**4)
        return p
    stations=np.linspace(0,1,7) if s>0 else [0,1]
    for t in [0,1]:
        grid(paint,[[reveal(u,t,q) for u in gu] for q in stations])
        line2(trim,[aperture(u,t) for u in gu],.0053 if s>0 else .012,2)
    for k in [-1,1]:
        grid(paint,[[reveal(k,t,q) for t in gt] for q in stations])
        line2(trim,[aperture(k,t) for t in gt],.0053 if s>0 else .014,2)
        line2(cloth,[wind(s,k,t)-Y*.026-X*.028*k for t in kvals[1:-1]],.017,2)
        if s>0:
            seam=[deck(s,k*(.801+.042*t),t)+Y*.0017 for t in np.linspace(0,1,16)]
            sweep=[deck(s,k*u,t)+Y*.0017 for u,t in [(.844,.963),(.85,.984),(.86,1.)]]
            line2(trim,seam[:-1]+sweep+[aperture(k*.93,.0)+vec*.002],.00152,2)
        else:
            def hoodrim(t):
                return .726+.129*t+.034*sin(pi*t)
            seam=[deck(s,k*hoodrim(t),t)+Y*.0012 for t in np.linspace(1,0,24)]
            seam.extend(end(-1,k*u,upper(-1,u)-d,.0016) for u,d in [(.725,.001),(.723,.004),(.717,.011),(.714,.019),(.71,.026)])
            line2(trim,seam,.00146,1)
            line2(trim,[end(-1,k*u,h,.0014) for u,h in [(.385,.529),(.401,.569),(.448,.617),(.502,.65),(.579,.675),(.651,.689),(.712,.695)]],.00148,2)
    if s>0:
        # Roof radio aerial. Rubber bellows, a stepped sleeve and a tapered whip.
        sock=roof(-.017,.822)
        sph(rub,sock+Y*.006,[.032,.014,.052],N=16,M=7,p=.72)
        sph(trim,sock+Y*.018,[.024,.018,.041],N=16,M=6,p=.8)
        whip=unit(V(-.195,.634,.786))
        start=sock+Y*.021
        rev(dark,start,whip,[(.003,.014),(.02,.012),(.087,.009),(.092,.007)],16,True)
        for t in np.linspace(.019,.066,8):
            rev(rub,start,whip,[(t-.003,.011),(t,.012),(t+.002,.011)],10)
        rev(trim,start,whip,[(.08,.005),(.151,.0037),(.267,.00255),(.326,.0021)],10,True)
        sph(rub,start+whip*.327,[.004,.005,.004],N=8,M=5)
        # Conductive rails and 15 fine rear defogger traces
        for k in [-1,1]:
            line2(filament,[aperture(.956*k,t)-vec*.0019 for t in np.linspace(.07,.93,35)],.0012,2)
            block(trim,aperture(.957*k,.22)-vec*.004,[.012,.006,.014],.003)
        for t in np.linspace(.072,.929,15):
            line2(filament,[aperture(u,t)-vec*.0013 for u in np.linspace(-.956,.956,43)],.00036,1,3)
    else:
        grid(trim,[[deck(-1,u,t)+Y*.004 for u in np.linspace(-.9,.9,28)] for t in [.915,.948,.98,1.]])
        for i in [*range(-19,-8),*range(9,20)]:
            line2(black,[deck(s,i*.036,t)+Y*.007 for t in [.932,.952,.975]],.0033,2)
        group("ParkedWipers")
        for a,b in [(-.475,.17),(.201,.823)]:
            W=lambda u,t:wind(s,u,t,.014)
            line2(trim,[W(a,.01),W(a+.044,.022),W(a+.18,.034),W(a+.28,.068)],.009,3)
            line2(rub,[W(u,.086-.051*(u-a)) for u in np.linspace(a-.007,b,9)],.0084,3)
            line2(dark,[W(u,.087-.051*(u-a))+vec*.006 for u in np.linspace(a+.02,b-.009,9)],.0036,2)
            for t in [.15,.42,.67,.9]:
                u=a+t*(b-a)
                sph(trim,W(u,.087-.051*(u-a))+vec*.007,[.015,.009,.009],N=8,M=5)
            sph(trim,W(a,.007),[.019,.014,.026],N=10,M=6)
        group("Saloon")
        for k in [-1,1]:
            sph(trim,deck(s,k*.465,.807),[.014,.009,.019],N=10,M=6)
def arclen(p):
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    return t/t[-1]
def flank(d,z,h,off=0):
    v=h-.86
    return V(d*(.788-.128*v-.386*v*v-.009*z*z+.0024*cos(2.4*z)+off),h,z)
for d in [-1,1]:
    # curved side frame, concentric seals and side glass
    outside=np.array([wind(-1,d,k) for k in kvals[:-1]]+[roof(d,k) for k in kvals[:-1]]+[wind(1,d,1-k) for k in kvals])
    outerpts=[(-.759,.875),(-.727,.941),(-.593,1.055),(-.397,1.182),(-.215,1.266),(-.062,1.303),(.191,1.324),(.459,1.318),(.676,1.294),(.85,1.25),(.997,1.145),(1.062,1.035),(1.073,.961),(1.065,.91)]
    def f(z,h,dz=.0):return flank(d,z,h,dz)
    pts=smooth(outerpts,5)
    lc=CubicSpline(arclen(pts),pts)(arclen(outside))
    inside=np.array([f(z,h) for z,h in lc])
    # The A- and C-post surfaces end on the same thirteen stations as the sill.
    # A shared edge avoids daylight between the curved pillar and its shoulder.
    stations=np.linspace(0,1,13)
    arc=arclen(outside)
    toe=np.array([ease(min(j,1-j)/.112) for j in arc])[:,None]
    heel=V(.0023*d,.0016,0)
    crown=heel+toe*V(.0121*d,.0117,0)
    def frame(t):return (1-t)*outside+t*inside+crown*sin(pi*t)
    grid(paint,[frame(t) for t in stations])
    gutter=[roof(d*.985,k)+Y*.003 for k in kvals]
    line2(trim,gutter,.0046,1)
    line2(rub,[p+Y*.004 for p in gutter],.0024,1)
    line2(trim,[p+X*.008*d for p in gutter],.00153,1)
    # Seat the lining below the C-pillar instead of cutting through its return.
    recess=np.exp(-((inside[:,2:3]-.84)/.252)**2)
    inner=inside-X*.021*d-Y*.003-recess*V(.009*d,.029,.03)
    grid(cloth,[(1-t)*(outside+V(-.025*d,-.032,0))+t*inner for t in np.linspace(0,1,4)])
    grid(cloth,[inside,inner])
    bottom=np.array([side(d,z,H(z)) for z in np.linspace(-.959,1.344,33)])
    innerbase=np.array([f(z,h) for z,h in zip(np.linspace(-.759,1.065,33),np.linspace(.875,.910,33))])
    bridge=[(1-t)*bottom+t*innerbase+heel*sin(pi*t) for t in stations]
    for i,t in enumerate(stations):
        bridge[i][0]=frame(t)[0]
        bridge[i][-1]=frame(t)[-1]
    grid(paint,bridge)
    grid(trim,[[f(z,.876+.019*(z+.759),-.014),V(d*.741,.845+.018*z,z)] for z in np.linspace(-.76,1.052,21)])
    line2(trim,inside[::2].tolist(),.013,2)
    line2(rub,innerbase[::4],.014,3)
    line2(black,innerbase[::4]+X*.012*d+Y*.006,.0044,3)
    # arc side windows over their curved surface
    P=[f(z,h,-.007) for z,h in lc]
    slab=[]
    for t in np.linspace(0,1,10):
        slab.append([f(z,h*t+(1-t)*(.875+(z+.759)*.01944),-.007) for x,h,z in P])
    grid(glass,slab)
    line2(rub,[p+X*.011*d-Y*.003 for p in inside],.0042,2)
    line2(dark,[p+X*.015*d+Y*.009 for p in innerbase],.0028,2)
    line2(rub,[p-X*.004*d+Y*.012 for p in innerbase],.0036,2)
    for k in [-1,1]:
        line2(black,[f(z+k*.049,h,.005) for z,h in zip(np.linspace(.12,.228,8),np.linspace(.883,1.31,8))],.0053,2)
    grid(trim,[[f(z,h,.001) for z in [a-.052,a,a+.052]] for a,h in zip(np.linspace(.12,.228,7),np.linspace(.882,1.328,7))])
    line2(rub,[f(z,h,.008) for z,h in zip(np.linspace(.12,.228,5),np.linspace(.882,1.332,5))],.006,2)
    fin=[(.918,.915),(.937,.982),(.979,1.083),(.999,1.133),(1.035,1.087),(1.058,1.016),(1.061,.921),(1.012,.912)]
    surface(trim,lambda z,h,o:f(z,h,o+.001),fin,3,.002)
    outline(rub,lambda z,h,o:f(z,h,.004),fin,.0028,2)
    line2(trim,[f(z,h,.005) for z,h in [(.918,.915),(.936,.982),(.974,1.08),(.997,1.139)]],.0071,2)
    # Follow the stamped window aperture down into the actual door gaps.
    seam=frame(.777)+V(.0012*d,.0008,0)
    line2(trim,seam,.00143,1)
    centreSeam=[side(d,.112,.857,.002)]
    for i,strip in enumerate(bridge):
        z=.112+.008*i/(len(bridge)-1)
        centreSeam.append(V(np.interp(z,strip[:,2],strip[:,0]),np.interp(z,strip[:,2],strip[:,1]),z)+V(.0017*d,.0008,0))
    line2(trim,centreSeam,.00146,1)
    ca=[side(d,1.076,h,.002) for h in np.linspace(.878,H(1.076),5)]
    # Follow the moving section plane as the back door curves into the pillar.
    for i,strip in enumerate(bridge[1:10],1):
        near=strip[:,2]
        t=i/9.
        pos=1.076*(1-t*t)+seam[-1,2]*t*t
        z=min(pos,near[-1])
        ca.append(V(np.interp(z,near,strip[:,0]),np.interp(z,near,strip[:,1]),z)+V(.0012*d,.0016,0))
    line2(trim,ca+[seam[-1]],.00147,1)
    line2(trim,[side(d,-.803,.846,.002),side(d,-.803,H(-.803),.001),seam[0]],.00146,2)
    for z in [.108,.933]:
        cyl(trim,V(.718*d,.853,z),V(.718*d,.889,z),.0052,10)
        sph(trim,V(.718*d,.892,z),[.008,.009,.008],N=10,M=6,p=.8)
    for edge in [gutter[0],gutter[-1]]:
        sph(rub,edge,[.007,.006,.012],N=10,M=6,p=.8)
    # Rounded end caps on each outer window scraper
    for p in [innerbase[0],innerbase[-1]]:
        sph(trim,p,[.017,.015,.022],N=12,M=7,p=.78)
    # mirrors and door cards
    surface(trim,f,[(-.771,.864),(-.639,.858),(-.59,.879),(-.589,.996),(-.62,1.015),(-.755,.914)],bulge=.022)
    # Housing and the game mirror use the same local basis. Tip the
    # normals halfway between the driver and the rearward centre ray.
    p=V(.925*d,.953,-.545)
    n=unit(unit(V(-.36,1.172,.237)-p)+unit(V(.162*d,-.091,1)))
    right=unit(np.cross(Y,n));axes=(right,np.cross(n,right),n)
    sph(trim,p-n*.077,[.121,.072,.071],axes,N=24,M=12,p=.74)
    sph(rub,p-n*.032,[.114,.065,.028],axes,N=20,M=8,p=.74)
    sph(chrome,p-n*.012,[.102,.056,.010],axes,N=24,M=9,p=.704,tone=.7)
    line2(trim,[p-n*.012+right*x+axes[1]*y for x,y in ellipse(0,0,.104,.057,.69,32)],.0065,2,6,True)
    line2(trim,[V(.768*d,.912,-.666),V(.822*d,.916,-.633),V(.87*d,.922,-.616)],.029)
    block(trim,[.749*d,.589,.078],[.052,.511,1.791],.023)
    # upper belt bolster and front sail-panel trim
    grid(trim,[[V(d*x,h+.018*z,z) for x,h in [(.714,.779),(.718,.848),(.726,.865),(.756,.869),(.76,.853),(.76,.784)]] for z in np.linspace(-.794,1.098,13)])
    grid(cloth,[[V(d*x,h,z) for x,h in [(.677,.743),(.68,.803),(.694,.846),(.719,.854),(.766,.855)]] for z in [-.984,-.774,-.652,-.55]])
    block(trim,[.728*d,.663,-.685],[.055,.316,.25],.021)
    for z in [-.225,.609]:
        sph(cloth,[.726*d,.674,z],[.021,.151,.369],N=16,M=10,p=.71)
        sph(trim,[.705*d,.588,z],[.061,.043,.249],N=16,M=10,p=.74)
        sph(black,[.709*d,.748,z-.177],[.013,.036,.076],N=16,M=7,p=.77)
        sph(metal,[.695*d,.758,z-.177],[.009,.014,.057],N=16,M=7,p=.7)
    grid(trim,[[f(z,h,-.055) for z in [a-.046,a+.046]] for a,h in zip(np.linspace(.159,.216,5),np.linspace(.846,1.335,5))])
    # belt
    line2(black,[f(.19,1.273,-.063),f(.175,1.001,-.07),V(.696*d,.536,.242)],.014,4,5)
block(trim,[0,.309,.096],[1.489,.054,2.095],.02)
# seats
for s in [-1,1]:
    x=.36*s
    for z in [.064,.777]:
        row=z>.5
        v=unit(V(0,1,.265 if not row else .245))
        w=V(0,v[2],-v[1])
        frame=(X,v,w)
        c=V(x,.719 if not row else .69,z+.267)
        sph(trim,V(x,.421,z),[.284,.093,.267],N=36,M=18,p=.56,seat_detail=True)
        sph(cloth,V(x,.471,z),[.203,.027,.237],N=36,M=16,p=.65,seat_detail=True)
        sph(trim,c,[.272,.312,.082],frame,N=44,M=22,p=.65,seat_detail=True)
        sph(cloth,c+w*.046,[.212,.271,.049],frame,N=40,M=22,p=.72,seat_detail=True)
        for k in [-1,1]:
            sph(trim,c+w*.057+X*k*.215,[.058,.253,.061],frame,N=28,M=18,p=.86,seat_detail=True)
            sph(cloth,V(x+k*.233,.483,z),[.046,.048,.253],N=28,M=16,p=.71,seat_detail=True)
            if not row:
                cyl(chrome,c+X*k*.072+v*.27,c+X*k*.072+v*.407,.008)
        if not row:
            sph(trim,c+v*.406,[.133,.096,.073],frame,N=44,M=24,p=.63,seat_detail=True)
# rear shelf and central rearview mirror
block(trim,[0,.862,1.205],[1.338,.101,.48],.039)
# High-level brake lamp on the parcel shelf, with an inclined shroud
sph(trim,[0,.987,1.218],[.156,.086,.109],N=20,M=9,p=.53)
block(black,[0,1.051,1.302],[.278,.056,.021],.009)
block(brake,[0,1.054,1.315],[.253,.034,.013],.005)
for i in [-2,-1,0,1,2]:block(trim,[i*.041,1.054,1.322],[.0014,.032,.002])
for k in [-1,1]:
    p=V(.387*k,.917,1.202)
    sph(trim,p,[.133,.027,.093],p=.78,N=22,M=6)
    for i in range(-5,6):
        block(black,p+Y*.026+Z*.01*i,[.149-.002*i*i,.002,.003])
cyl(trim,[0,1.312,-.452],[0,1.256,-.362],.012)
p=V(0,1.252,-.329)
n=unit(unit(V(-.36,1.172,.237)-p)+unit(V(0,-.045,1)))
right=unit(np.cross(Y,n));axes=(right,np.cross(n,right),n)
sph(trim,p-n*.024,[.139,.043,.022],axes,p=.46)
sph(chrome,p-n*.010,[.126,.034,.008],axes,p=.49,tone=.39)
line2(trim,[p-n*.006+right*x+axes[1]*y for x,y in ellipse(0,0,.128,.034,.42,48)],.0064,2,6,True)
# Rear light assemblies. Each reflector sits in a separate pocket and the four
# windows meet the ribs in the housing without a second tinted sheet over them.
wine=mat('Tail surround','42090d',.30,.18,'160304')
lens=mat('ClearLens','afc1cb',.12,.059,None,.205)
burgundy=mat('Tail acrylic','a2020d',.045,.081,None,.248)
clearcoat=mat('Reverse acrylic','f3f5ff',.04,.091,None,.213)
darkwine=mat('Optic seal','190d0f',.10,.31)
silvering=mat('Silvered optics','faf4ed',.94,.193,'301d1a')
def uv_face(m,g,colors,uv):
    # The polar atlas is proportional to the radius of the actual reflector.
    where=len(light_uv[m])
    grid(m,g,True,col=colors)
    light_uv[m][where:]=np.asarray(uv).reshape(-1,2).tolist()

# T100 saloon. Dimensions of each half lamp are traced in frontal projection.
# u is a station in the lateral loft, a is distance from the optical centreline.
angle_for=func([(0,0),(207,.437),(244,.507),(285,.602),(320,.69),(350,.776),(384,.878),(410,.968),(431,1.055),(447,1.149),(456,1.22),(461,1.266),(465,1.304)])
def lat(a):return sin(angle_for(a))
def height(y):return .934-(y-398)*.001679
def split(y):return 359.85-.190*(y-440)
def division(a):return 494.-.036*(a-350.)
# A small-radius fillet joins straight chamber edges without allowing a
# periodic cubic spline to overshoot into the adjacent lens.
def rounded_lens(points):
    v=np.array(points,dtype=float)
    ring=[]
    for j,c in enumerate(v):
        a,b=v[j-1],v[(j+1)%len(v)]
        near=abs(c[0]-split(c[1]))<3 or abs(c[1]-division(c[0]))<3
        r=min(.48*np.linalg.norm(c-a),.48*np.linalg.norm(c-b),2.65 if near else 18.)
        p=c+unit(a-c)*r
        q=c+unit(b-c)*r
        ring.extend((1-t)**2*p+2*t*(1-t)*c+t*t*q for t in (0.,.25,.5,.75,1.))
    out=[]
    for a,b in zip(ring,ring[1:]+ring[:1]):
        out.extend(np.linspace(a,b,max(1,ceil(np.linalg.norm(a-b)/6)),endpoint=False))
    return np.asarray(out)
def shoulder(a,y):
    # Invert the loft at the projected point, compensating for the shoulder
    # roll above the belt. Keep a little extra wrap along the outer corner.
    if y>574:return lat(a)
    w=Xprofile(height(y))-.022+convex(a,y)
    target=a/580+.003*ease((a-400)/54)
    u=target/w
    for _ in range(2):
        u=target/(w+.029*(1-u*u))
    return lat(a)+(u-lat(a))*.83*ease((574-y)/15)
def convex(a,y):
    # The complete lens follows the crown of the rear wing.
    return .020-.005*((a-356)/122)**2-.005*((y-504)/67)**2
for k in [-1,1]:
    def face(a,y,z):
        return end(1,k*shoulder(a,y),height(y),z)
    def cover(a,y,off=0):return face(a,y,convex(a,y)+off)
    lamp=[(244,517),(249,496),(264,477),(288,460),(321,450),(358,443),(398,437),(420,437),(436,445),(448,458),(456,475),(460,495),(461,515),(459,531),(453,544),(443,551),(420,555),(384,557),(342,559),(309,560),(285,560),(264,557),(252,548),(246,534)]
    pp=smooth(lamp,4,True)[:-1]
    mid=np.array([354.,506.])
    def rib(m,profile):
        grid(m,[[cover(x,y,z) for x,y in mid+(pp-mid)*t] for t,z in profile],True)
    # A seal, rounded outside return, dark rim and the cast backing.
    rib(black,[(1.026,-.025),(1.028,-.013),(1.019,-.008)])
    rib(darkwine,[(1.022,-.008),(1.012,-.003),(1.005,-.002)])
    rib(wine,[(1.01,-.003),(.999,.0004),(.988,.0012),(.965,.001),(.93,-.001),(.904,-.006)])
    rib(wine,[(.944,-.006),(.72,-.008),(.48,-.009),(.25,-.009),(.0,-.009)])
    # Separate pods on each side of the trunk-lid joint. The white sections
    # are divided from the red by a single uninterrupted near-horizontal line.
    def horizontal(x,sign):return (x,division(x)+sign*1.48)
    def vertical(y,sign):return (split(y)+sign*1.55,y)
    def corner(dx,dy):
        x=350.
        for _ in range(5):x=split(division(x)+dy*1.48)+dx*1.55
        return horizontal(x,dy)
    upperIn=[horizontal(255,-1),(260,488),(275,475),(296,464),(320,456),
             vertical(449,-1),corner(-1,-1)]
    upperOut=[vertical(449,1),(378,445),(401,442),(419,443),(434,450),(444,461),
              (451,475),horizontal(453,-1),corner(1,-1)]
    lowerIn=[horizontal(253,1),corner(-1,1),vertical(554,-1),(308,555),(277,554),
             (264,550),(255,542),(251,527)]
    lowerOut=[corner(1,1),horizontal(454,1),(456,507),(456,523),(451,538),(441,546),
              (423,549),(392,551),(365,552),vertical(553,1)]
    def chamber(path,m,acrylic,center,bright=False):
        ring=rounded_lens(path)
        centre=np.array(center,dtype=float)
        half=np.ptp(ring,axis=0)*.53
        n=len(ring)
        tint=np.array([.89,.948,1]) if bright else np.array([1.,.026,.036])
        def ringAt(t):
            return centre+(ring-centre)*t
        def roll(mtl,profile,opacity=1):
            grid(mtl,[[cover(x,y,z) for x,y in ringAt(t)] for t,z in profile],True,
                np.broadcast_to(tint*opacity,(len(profile),n,3)))
        roll(wine,[(1.013,-.006),(1.013,-.001),(1.006,.0007),(1.,.0009),(.992,-.002)])
        roll(silvering,[(.99,-.003),(.989,.0001),(.968,.0003),(.961,-.0016)],.94)
        cup=[];uv=[];tones=[]
        for t in (0.,.16,.25,.35,.472,.57,.694,.812,.918,.984):
            row=[];tex=[];col=[]
            for j,(x,y) in enumerate(ringAt(t)):
                z=-.0086+.0078*t*t+.00073*sin(t*pi)*(-1 if j%2 else 1)
                row.append(cover(x,y,z))
                tex.append(np.clip(.5+.48*(np.array([x,y])-centre)/half,.009,.991))
                weight=(.91+.086*cos(.456*j)) if bright else (.69+.191*cos(.67*j))
                col.append([weight]*3)
            uv.append(tex);tones.append(col);cup.append(row)
        uv_face(m,cup,tones,uv)
        # Molded diffuser over the reflector. Staggered flutes and narrow bands.
        grid(acrylic,[[cover(x,y,.0009+.002*(1-t*t)) for x,y in ringAt(t)] for t in (0,.18,.38,.58,.74,.886,.938,.975,1)],True)
        roll(silvering,[(.154,-.007),(.18,-.0048),(.199,-.007)],.79 if bright else .51)
        for t in (.33,.545,.758):
            roll(silvering,[(t-.007,-.0066+.007*t*t),(t,-.0056+.007*t*t),(t+.008,-.0068+.007*t*t)],.77 if bright else .35)
        # Clear reflector behind the upper section.
        pc=cover(*centre,-.0056)
        norm=unit(cover(*centre,.01)-pc)
        right=unit(np.cross(Y,norm))
        ax=(right,Y,norm)
        if bright:
            sph(silvering,pc,[.011,.01,.004],ax,16,6,tone=.98)
        else:
            sph(m,pc,[.014,.011,.006],ax,16,6,tone=.75)
        # Fine strips of Fresnel ribbing just beneath the outside face.
        for axis in (0,1):
            count=26 if axis==0 else 13
            lo,hi=np.min(ring[:,axis]),np.max(ring[:,axis])
            for w in np.linspace(lo+.6,hi-.6,count):
                hits=[]
                for A,B in zip(ring,np.roll(ring,-1,axis=0)):
                    if (A[axis]-w)*(B[axis]-w)<0:
                        hits.append(A+(B-A)*(w-A[axis])/(B[axis]-A[axis]))
                if len(hits)!=2:continue
                points=np.linspace(*hits,5 if axis==0 else 8)
                strip=[]
                for v in [-.29,.29]:
                    step=np.array([v,0] if axis==0 else [0,v])
                    strip.append([cover(x,y,.0003+v*.0013) for x,y in points+step])
                tint0=tint*(.64 if axis==0 else .92)
                grid(silvering,strip,col=np.broadcast_to(tint0,(2,len(points),3)))
    chamber(upperIn,reverse,clearcoat,(311,478),True)
    chamber(upperOut,reverse,clearcoat,(414,472),True)
    chamber(lowerIn,tail,burgundy,(298,526))
    chamber(lowerOut,brake,burgundy,(395,522))
    # Cross-shaped separator is evaluated on one surface. Its long joint
    # follows a plane through both clear and red panels and the boot metal.
    def joint(y,offset):
        target=.6159-.000274*(y-440)
        u=shoulder(split(y),y)
        for _ in range(4):
            q=end(1,k*u,height(y),offset)
            u+=(target-abs(q[0]))/.8
        return end(1,k*u,height(y),offset)
    strip=np.linspace(442,558,49)
    def joint_edge(y,d,z):return joint(y,convex(split(y),y)+z)+X*k*d
    grid(darkwine,[[cover(a,division(a)+d,z) for a in np.linspace(253,454,76)]
                   for d,z in ((-1.11,-.0006),(-.83,.002),(.83,.002),(1.11,-.0006))])
    grid(trim,[[joint_edge(y,d,z) for y in strip] for d,z in
               ((-.0023,-.001),(-.00195,.0031),(-.00167,.00345),(.00167,.00345),(.00195,.0031),(.0023,-.001))])
    for y in [442,558]:
        grid(trim,[[joint(y,z)+X*k*d for z in np.linspace(.0015,convex(split(y),y)+.0034,10)]
                   for d in (-.00175,.00175)])
    # A pressed lip below each lamp catches a thin sliver of reflected light.
    panel=[(249,548),(260,557),(281,562),(309,563),(341,562),(367,561),(403,559),(431,557),(447,552),(456,544)]
    band='end'
    grid(paint,[[face(a,y+j,z) for a,y in smooth(panel,3)] for j,z in [(0,.001),(1.8,.002),(4,.0016),(7,-.0005)]])
    band='top'
    # Body seam follows the edge of the rear light and the raised shoulder.
    top=[deck(1,.801*k,.04)+Y*.0015,deck(1,.801*k,0)+Y*.0017]
    top.extend(end(1,k*u,upper(1,u)-d,.002) for u,d in
               [(.795,.0004),(.792,.002),(.791,.005),(.79,.009),(.79,.016),(.791,.027),(.79,.039),(.788,.049)])
    line2(trim,top+[joint(y,.0015) for y in (433,437,442)],.00158,2)
    bottom=[joint(y,.0015) for y in (558,565,574,584,595,604)]
    bottom.extend(face(x,y,.0015) for x,y in [(336,622),(328,635),(317,641),(302,644),(270,645),(191,645),(115,645),(0,645)])
    line2(trim,bottom,.00158,3)
# Curved, black, horizontal lock garnish over the squared plate recess.
def handle(x,h,d=0):
    return V(x*1.034,h,2.026-.018*(x/.332)**2+d)
shape=[(-.324,.747),(-.324,.775),(-.317,.796),(-.298,.808),(-.249,.812),(-.142,.814),(0,.815),(.142,.814),(.249,.812),(.298,.808),(.317,.796),(.324,.775),(.324,.747),(.295,.745),(.158,.745),(0,.745),(-.158,.745),(-.295,.745)]
edge=smooth(shape,4,True)[:-1]
c=np.array([.0,.78])
grid(trim,[[handle(x,y,d) for x,y in c+(edge-c)*u] for u,d in [(1.,-.071),(1.,-.009),(.999,-.004),(.984,.0),(.939,.002),(.80,.0026),(.6,.0032),(.3,.0036),(0,.0037)]],True)
outline(rub,handle,shape,.0018)
for k in [-1,1]:
    block(trim,[.141*k,.743,1.989],[.069,.006,.035],.002)
    block(beam,[.141*k,.739,1.989],[.047,.005,.021],.002)
    line2(dark,[handle(k*x,.749,.001) for x in [.007,.132,.229,.292]],.0015,2)
rev(black,V(0,.775,2.03),Z,[(-.003,.016),(.001,.0165),(.002,.015)],24,True)
rev(metal,V(0,.775,2.03),Z,[(.001,.013),(.003,.013),(.0038,.011)],24,True)
block(black,[0,.775,2.034],[.0024,.014,.002],.0007)
# Flared bird emblem, chromed ridges and thin shadow beneath the casting.
badge=end(1,0,.859,.002)
axis=unit(V(0,1,-.19));out=unit(np.cross(X,axis))
def mark(x,y,d):return badge+X*x+axis*y+out*d
bird=[(0,-.024),(.018,-.022),(.036,-.013),(.048,.002),(.049,.016),(.042,.023),(.028,.022),(.013,.019),(0,.018),(-.013,.019),(-.028,.022),(-.042,.023),(-.049,.016),(-.048,.002),(-.036,-.013),(-.018,-.022)]
surface(trim,mark,bird,3,.002)
outline(chrome,lambda u,h,z:mark(u,h,.003),bird,.0033)
for k in [-1,1]:
    wing=[mark(x*k,y,.005) for x,y in [(.004,-.022),(.007,-.009),(.012,.002),(.021,.012),(.036,.02)]]
    line2(chrome,wing,.0036,3)
    line2(chrome,[mark(x*k,y,.004) for x,y in [(.002,-.021),(.003,-.012),(.005,.001),(.011,.011),(.018,.017)]],.0034,3)
line2(chrome,[mark(0,y,.005) for y in [-.02,-.003,.017]],.0034,2)


# front lighting units and grill surround
def F(o,k=1):return lambda u,h,d:end(-1,k*u,h,d+o)
for k in [-1,1]:
    pts=[(.409,.542),(.412,.592),(.49,.646),(.612,.685),(.747,.694),(.855,.668),(.893,.615),(.866,.564),(.756,.541),(.585,.532)]
    surface(chrome,F(.008,k),pts,4,.013)
    outline(trim,F(.006,k),pts,.0024)
    inner=[(.441,.557),(.47,.604),(.554,.652),(.649,.665),(.695,.64),(.687,.588),(.649,.553),(.529,.547)]
    outer=[(.684,.553),(.705,.615),(.732,.677),(.788,.68),(.846,.658),(.875,.614),(.851,.574),(.773,.553)]
    for p in [inner,outer]:
        surface(metal,F(.022,k),p,6,.007)
    # Retain the fluted optics inside the two original T100 cavities.
    # No separate circular inserts on top of the glass.
    surface(beam,F(.031,k),inner,4,.004)
    for u in np.arange(.488,.654,.013):
        h=.59+(u-.49)*.107
        line2(chrome,[F(.036,k)(u,h-.035,0),F(.039,k)(u,h,0),F(.036,k)(u,h+.035,0)],.0014,2,4)
    for t in range(11):
        u=.713+t*.014
        line2(metal,[F(.034,k)(u,h,0) for h in [.572,.608,.654-.009*abs(t-5)/5]],.00068,2,5)
    surface(lens,F(.045,k),pts,4,.006)
    outline(trim,F(.026,k),pts,.00156,3)
    outline(chrome,F(.044,k),pts,.0019,3)
    p=smooth(pts,4,True)
    grid(chrome,[[F(q,k)(u,h,0) for u,h in p]for q in [.006,.025]])
    grid(lens,[[F(q,k)(u,h,0) for u,h in p]for q in [.025,.045]])
    outergrille=[(.145,.547),(.238,.55),(.323,.555),(.366,.588),(.384,.642),(.344,.662),(.247,.667),(.207,.645),(.173,.59)]
    surface(black,F(.004,k),outergrille,4,.001)
    outline(chrome,F(.01,k),outergrille,.009)
    for i in range(5):
        h=.565+.019*i
        line2(dark,[F(.01,k)(u,h,0) for u in np.linspace(.175+.013*i,.33+.007*i,4)],.004,2)
    fog=ellipse(.632,.292,.121,.041,.88)
    surface(black,F(.005,k),fog,3,.001)
    outline(trim,F(.008,k),fog,.00256)
    surface(trim,F(.012,k),ellipse(.632,.292,.094,.035,.9),3,.003)
    surface(beam,F(.019,k),ellipse(.632,.292,.061,.029),2,.003)
    surface(lens,F(.027,k),ellipse(.632,.292,.066,.032),2,.005)

grill=[(-.138,.548),(0,.548),(.138,.548),(.176,.597),(.206,.656),(.123,.674),(0,.675),(-.123,.674),(-.206,.656),(-.176,.597)]
surface(black,F(.006),grill,4)
outline(chrome,F(.009),grill,.01,4)
for u in np.linspace(-.166,.166,19):
    line2(dark,[end(-1,t*u,h,.011) for t,h in [(.754,.559),(.842,.594),(.957,.626),(1,.666)]],.0042,2)
    line2(metal,[end(-1,t*u,h,.014) for t,h in [(.754,.559),(.842,.594),(.957,.626),(1,.666)]],.0011,2,4)
lower=ellipse(0,.285,.483,.054,.4,20)
surface(black,F(.005),lower,4,.0)
outline(trim,F(.005),lower,.004)
line2(dark,[end(-1,u,.283,.01) for u in np.linspace(-.478,.478,13)],.005,2)
for u in [-.397,-.24,-.078,.078,.24,.397]:
    line2(trim,[end(-1,u,h,.012) for h in [.232,.269,.304,.339]],.008,2)
# emblems in chrome
for s,c,u in [(-1,deck(-1,0,.059)+Y*.004,unit(V(0,.184,1)))]:
    w=np.cross(X,u);A=(X,u,w)
    sph(trim,c,[.042,.024,.008],A,N=24,M=8)
    line2(chrome,[c+X*x+u*h+w*.006 for x,h in ellipse(0,0,.04,.021)],.0026,2,5,True)
    for k in [-1,1]:
        line2(chrome,[c+X*x*k+u*h+w*.009 for x,h in [(.006,-.019),(.008,-.01),(.016,.002),(.029,.01),(.034,.009)]],.004,3)
    line2(chrome,[c+w*.009-u*.018,c+w*.009+u*.02],.0024,3)
# script marque and trim level
textshape={
'L':[[(.14,1),(.12,.72),(.09,.32),(.03,.07),(.36,.06),(.77,.11)]],
'a':[[(.73,.54),(.43,.64),(.17,.48),(.087,.166),(.18,.041),(.48,.111),(.71,.55),(.68,.21),(.79,.065)]],
'n':[[(.09,.61),(.052,.09),(.22,.41),(.49,.636),(.689,.55),(.67,.107),(.8,.079)]],
'o':[[(.393,.66),(.17,.58),(.056,.311),(.16,.06),(.455,.034),(.664,.237),(.679,.564),(.393,.66)]],
's':[[(.681,.557),(.492,.67),(.168,.594),(.061,.471),(.245,.336),(.521,.262),(.547,.116),(.294,.04),(.036,.131)]],
}
# Italic script bonded below the left lamp. Thin dark foam below the chrome.
for i,ch in enumerate("Lanos"):
    for stroke in textshape[ch]:
        pp=[end(1,-.654+.044*(i*.933+x+.32*y),.583+.034*y,.003) for x,y in stroke]
        line2(black,pp,.0036,3)
        line2(chrome,[p+.003*Z-X*.001 for p in pp],.0032,3)

# registration plates and pressed glyphs
blue=mat('Plate strip','154277',.05,.48)
yellow=mat('Plate stripe','f5cb3b',.05,.49)
font={
        'Т':[[[0,1],[1,1]],[[.5,1],[.5,0]]],
        'А':[[[0,0],[.44,1],[.56,1],[1,0]],[[.2,.36],[.8,.36]]],
        '0':[[[.25,0],[.75,0],[1,.16],[1,.84],[.75,1],[.25,1],[0,.84],[0,.16],[.25,0]]],
        '7':[[[0,1],[1,1],[.23,0]]],
        '1':[[[0,.73],[.55,1],[.55,0]],[[.17,0],[1,0]]],
        '5':[[[1,1],[.05,1],[.04,.55],[.29,.62],[.77,.62],[1,.5],[1,.131],[.799,.013],[.211,.013],[0,.129]]],
        'К':[[[0,1],[0,0]],[[1,1],[0,.45],[.25,.57],[1,0]]],
        'Н':[[[0,0],[0,1]],[[0,.5],[1,.5]],[[1,1],[1,0]]],
}
for s,yc,z in [(-1,.406,2.165),(1,.675,1.963)]:
    # 520 mm white registration plate with a narrow plastic dealer frame.
    block(trim,[0,yc,s*z],[.553,.134,.026],.009)
    block(rub,[0,yc-.056,s*(z+.011)],[.514,.017,.007],.003)
    line2(metal,[V(x,yc-.063,s*(z+.015)) for x in [-.248,0,.248]],.0009,2,4)
    for k in (-1,1):
        block(trim,[k*.268,yc,s*(z+.013)],[.013,.115,.009],.0025)
        for t in (-1,1):
            p=V(k*.267,yc+t*.043,s*(z+.017))
            cyl(dark,p,p+s*Z*.002,.0031,8)
    block(white,[0,yc,s*(z+.014)],[.520,.112,.006],.003)
    line2(black,[V(s*x,yc+h,s*(z+.017)) for x,h in ellipse(0,0,.258,.054,.147,24)],.0018,2,4,True)
    for i,letter in enumerate('АН0715ТК'):
        wid=.038
        height=.071
        x=[-.201,-.15,-.087,-.036,.015,.066,.136,.192][i]
        for strip in font[letter]:
            path1=[V(s*(x+u*wid),yc-.035+height*v,s*(z+.017)) for u,v in strip]
            line(black,path1,.0051,6)
    block(blue,[-.236*s,yc,s*(z+.018)],[.034,.105,.002])
    block(yellow,[-.236*s,yc+.014,s*(z+.019)],[.024,.008,.002])
    for pts in [[(-.247,-.009),(-.247,-.027),(-.239,-.027),(-.239,-.009)],[(-.233,-.027),(-.229,-.009),(-.224,-.027)],[(-.232,-.021),(-.225,-.021)]]:
        line(white,[V(s*x,yc+y,s*(z+.02)) for x,y in pts],.0013,4)
    for k in [-1,1]:
        q=V(.126*k,yc,(z+.018)*s)
        cyl(dark,q,q+Z*s*.004,.0046,10)
        cyl(metal,q+Z*s*.003,q+Z*s*.005,.0032,8)
        block(black,q+Z*s*.005,[.0048,.00085,.001])
        block(black,q+Z*s*.005,[.00085,.0048,.001])
# 185/60 R14 wheel assemblies. Full dimensions in metres.
def raised_type(word,angle,radius,scale):
    alpha={
      'S':'bafgicd','T':'aht','E':'afged','P':'afbgj','R':'afbgjk','U':'febcd','N':'feibc',
      '1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgecd','7':'abc','8':'abcdefg','9':'abfgcd','0':'abcdef','H':'febcg','/':'x'
    }
    alpha['S']='afgcd';alpha['P']='afbeg';alpha['R']='afbegk'
    strokes={'a':((0,2),(1,2)),'b':((1,2),(1,1)),'c':((1,1),(1,0)),'d':((0,0),(1,0)),'e':((0,0),(0,1)),'f':((0,1),(0,2)),'g':((0,1),(1,1)),'h':((.5,2),(.5,1)),'t':((.5,1),(.5,0)),'i':((0,2),(1,0)),'k':((0,1),(1,0)),'x':((0,0),(1,2))}
    for j,ch in enumerate(word):
        theta=angle-s*(j-(len(word)-1)*.5)*scale*1.52/radius
        rad=Y*cos(theta)+Z*sin(theta)
        tang=np.cross(rad,out)
        c=h+out*.0943+rad*radius
        for char in alpha.get(ch,''):
            (x0,y0),(x1,y1)=strokes[char]
            p=c+(tang*(x0-.5)+rad*(y0-1))*scale
            q=c+(tang*(x1-.5)+rad*(y1-1))*scale
            v=unit(np.cross(q-p,out))*(scale*.097)
            quad(dark,p+v,p-v,q-v,q+v,.45)
for z,d in [(-1.26,'F'),(1.26,'R')]:
    for s,a in [(-1,'L'),(1,'R')]:
        h=V(.705*s,.29,z)
        out=X*s
        def ring(m,p,n=48,cap=False,col=None):
            rev(m,h,out,p,n,cap,None if col is None else [[v]*3 for v in col])
        if d=='F':
            # Floating caliper and piston housing do not spin with the hub
            group('Caliper'+d+a,h)
            block(dark,h+Z*.116-X*s*.01,[.067,.129,.054],.012)
            block(metal,h+Z*.114+X*s*.025,[.029,.11,.033],.009,tone=.43)
            for i in [-1,1]:
                c=h+Z*.104+Y*i*.035+X*s*.026
                cyl(metal,c,c+out*.012,.019,12)
                cyl(dark,c+out*.011,c+out*.013,.011,10)
                cyl(chrome,c+out*.014,c+out*.016,.006,6)
                block(dark,h+Z*.107+Y*i*.054,[.048,.013,.046],.003)
            line2(chrome,[h+out*.042+Z*p+Y*q for q,p in [(-.04,.117),(-.029,.132),(-.013,.133),(0,.121),(.013,.133),(.029,.132),(.04,.117)]],.0013,2)
            line2(rub,[h-out*.019+Z*.131,h-out*.058+Z*.116+Y*.036,h-out*.07+Y*.14],.005,3)
            group('Saloon')
        group(d+a,h)
        # Compound rubber profile, shoulder, bead lips and moulded sidewall.
        ring(rub,[(-.07,.178),(-.08,.187),(-.089,.21),(-.092,.235),(-.089,.26),(-.08,.279),(-.068,.283),(.068,.283),(.08,.279),(.089,.259),(.093,.235),(.093,.218),(.089,.201),(.078,.181),(.072,.177),(-.07,.178)],64,
             col=[.45,.75,.9,.82,.67,.64,.41,.42,.67,.91,.94,.98,.85,.67,.48,.41])
        for x,r in [(.09,.202),(.093,.214),(.0925,.242),(.0905,.254)]:
            ring(rub,[(x-.001,r-.002),(x+.001,r),(x+.001,r+.0014),(x-.001,r+.002)],48)
        raised_type('185/60 R14',0,.227,.009)
        raised_type('STEPPE',pi,.227,.011)
        raised_type('82H',pi/2,.227,.007)
        # Localized shoulder wear and narrow circumferential ridges
        for radius,axial in [(.207,.0917),(.248,.0925)]:
            ring(rub,[(axial-.001,radius-.0012),(axial+.00035,radius),(axial-.001,radius+.0012)],64,col=[.4,.93,.76])
        # 48 directional pitches with shifted inner and outer shoulders.
        # Each tread block has sloped groove walls and a darkened inner sipe.
        for i in range(48):
            theta=tau*i/48
            def tread(theta,w,r):
                return h+out*w+(Y*cos(theta)+Z*sin(theta))*r
            for k in [-1,1]:
                for j,(inner,outer,phase,skew,halfspan) in enumerate([(.003,.035,.0,.029,.054),(.041,.078,.047,.067,.053)]):
                    def patch(f,r):
                        return [tread(theta+phase+skew*t+f*dt,k*(inner+(outer-inner)*t),r-(.0056*t if j else .0003*t)) for t,dt in [(0,-halfspan),(0,halfspan),(1,halfspan),(1,-halfspan)]]
                    top=patch(1,.290)
                    low=patch(1.117,.2826)
                    grid(rub,[low,top],True,[[[.52]*3]*4,[[.74]*3]*4])
                    poly(rub,top,.97 if i%2 else .85)
                    if j:
                        q=[]
                        for t in [.0,.49,.93]:
                            th=theta+phase+skew*t-.011*sin(pi*t)
                            q.append([tread(th+da,k*(inner+(outer-inner)*t),.2902-.0056*t) for da in [-.0032,.0032]])
                        grid(rub,q,col=np.full((3,2,3),.25))
            # short chevrons and radial sidewall mould ridges
            for depth,tone in [(.0908,.9)]:
                q=[tread(theta+t,depth+x,r) for t,x,r in [(0,.0,.257),(.014,.0,.257),(.039,-.0052,.272),(.006,-.0052,.272)]]
                poly(rub,q,tone)
        ring(dark,[(-.071,.154),(.061,.154),(.06,.172),(-.071,.172)],48)
        if d=='F':
            # Two ventilated rotor faces with radial vanes, recesses and swept tracks.
            for x in [-.017,.003]:
                ring(metal,[(x,.054),(x,.126),(x+.004,.126),(x+.004,.054)],56,
                     col=[.39,.69,.79,.64])
            for i in range(26):
                t=i*tau/26
                rad=Y*cos(t)+Z*sin(t);tan=np.cross(out,rad)
                block(dark,h-out*.005+rad*.113,[.017,.021,.005],0,(out,rad,tan),.52)
            for i,r in enumerate([.067,.081,.099,.108,.122]):
                ring(metal,[(.0074,r),(.0074,r+.001)],44,col=[.41,.63])
            ring(dark,[(.006,.069),(.011,.069),(.014,.06),(.02,.059)],40,True)
        else:
            # Closed rear drum, retaining lip and heat ribs.
            ring(dark,[(-.052,.096),(-.048,.106),(.01,.106),(.018,.1),(.026,.066)],48,True)
            ring(metal,[(.013,.104),(.017,.103),(.019,.098)],40,col=[.22,.33,.23])
            for i in range(14):
                t=tau*i/14
                rad=Y*cos(t)+Z*sin(t);tan=np.cross(out,rad)
                block(dark,h-out*.014+rad*.107,[.048,.007,.006],0,(out,rad,tan),.72)
        # Rolled 14-inch rim. Dull grey enamel dulled by road film.
        # All dimensions are local. The valve and lug seats rotate with the face.
        ring(pressed,[(-.071,.184),(.076,.184),(.081,.186),(.085,.1865),(.088,.1855),
                      (.0895,.183),(.089,.181),(.087,.179),(.081,.1775),(.074,.176),
                      (.071,.173),(.067,.165),(.058,.160),(.052,.159),(.045,.157),
                      (.041,.153),(.041,.15),(.044,.144)],128,
             col=[.28,.47,.69,.8,.91,1.,.98,.83,.68,.78,.85,.77,.71,.61,.41,.26,.23,.27])
        ring(pressed,[(.039,.155),(.045,.151),(.051,.149),(.052,.146),(.053,.144)],128,
             col=[.16,.19,.3,.44,.55])
        # Each perforation goes through the dished face. Map a circle onto
        # a sector, with a returned lip and a shared boundary on both sides.
        def stamped_band(n,low,high,center,phase,profile,lip,steps=32,stretch=1.):
            depth=func(profile)
            for i in range(n):
                theta=tau*(i+phase)/n
                rd=Y*cos(theta)+Z*sin(theta)
                tan=Z*cos(theta)-Y*sin(theta)
                rows=[];colors=[]
                for rr,dx,tone,mix in lip:
                    row=[];color=[]
                    for j in range(steps):
                        a=tau*j/steps
                        cu,sn=cos(a),sin(a)
                        sign=max(abs(cu),abs(sn))
                        r=.5*((low+high)+(high-low)*cu/sign)
                        da=pi/n*sn/sign
                        radial=(1-mix)*(center+cu*rr)+mix*r*cos(da)
                        lateral=(1-mix)*rr*sn*stretch+mix*r*sin(da)
                        rad=hypot(radial,lateral)
                        edge=depth(rad)+dx
                        row.append(h+out*edge+radial*rd+lateral*tan)
                        phi=theta+atan2(lateral,radial)
                        dust=.89+.041*cos(7*phi)+.045*sin(3*phi)+.021*cos(43*phi+rad*138)
                        if n>4:dust*=1-.36*((rad-low)/(high-low))**2
                        color.append([tone*dust,tone*dust*.968,tone*dust*.91])
                    rows.append(row);colors.append(color)
                grid(vents if n>4 else pressed,rows,True,colors)
        def vent_pattern(n,stretch,steps):
            stamped_band(n,.100,.144,.122,.5,
                         [(.100,.084),(.109,.080),(.122,.071),(.136,.059),(.144,.053)],
                         [(.0142,-.006,.25,0),(.0142,-.002,.42,0),(.01465,-.00085,.68,0),
                          (.0156,-.00027,.975,0),(.0168,0,1,0),(.0168,0,.98,.46),(.0168,0,.95,1)],
                         steps,stretch)
        vent_pattern(16,1.,32)
        # One local insert per design. The browser shares it between the
        # four corners and mirrors the left pair about the wheel centre.
        if d=='F' and s==1:
            for n,stretch,steps in [(14,1.22,40),(12,1.52,48)]:
                group('Disc'+str(n),h)
                vent_pattern(n,stretch,steps)
                offsets[node]=O
            group(d+a,h)
        ring(pressed,[(.084,.100),(.085,.096),(.0855,.09),(.0848,.086),(.0828,.082),
                      (.079,.0785),(.073,.075),(.067,.072),(.064,.07)],
             128,col=[.86,.9,.91,.94,.87,.79,.69,.6,.51])
        # Concave bolt pockets on a 4 x 100 mm circle.
        stamped_band(4,.03,.070,.050,0,
                     [(.03,.064),(.05,.06),(.065,.0608),(.07,.064)],
                     [(.010,-.005,.16,0),(.010,-.003,.25,0),(.012,-.0017,.44,0),
                      (.014,0,.88,0),(.015,.001,.89,0),(.015,.0004,.75,.45),(.015,0,.66,1)],48)
        ring(pressed,[(.064,.03),(.065,.029),(.064,.0278),(.06,.0275),(.054,.0275)],
             64,col=[.58,.74,.57,.45,.28])
        ring(dark,[(.02,.04),(.055,.041),(.056,.026),(.067,.026),(.070,.025),
                   (.071,.021),(.0717,.019),(.08,.018),(.081,.017)],48,True,
             col=[.18,.38,.27,.54,.42,.29,.45,.53,.42])
        for i in range(4):
            q=h+.05*(Y*cos(i*tau/4)+Z*sin(i*tau/4))+out*.055
            rev(dark,q,out,[(-.008,.009),(.004,.011),(.005,.011),(.0059,.010)],24,True)
            rev(metal,q,out,[(.0055,.0094),(.007,.0101),(.016,.0101),(.0175,.0086)],6,False,
                [[t]*3 for t in (.26,.52,.62,.48)],i*.7)
            cyl(dark,q+out*.013,q+out*.01755,.0086,6)
            cyl(metal,q+out*.0175,q+out*.0177,.0056,12)
        valve=h+out*.063-Y*.165
        vx=unit(out+Y*.42)
        rev(rub,valve,vx,[(-.008,.008),(.004,.007),(.006,.005),(.022,.0038),(.025,.0038)],16,True)
        rev(dark,valve,vx,[(.021,.0043),(.022,.0045),(.030,.0044),(.031,.0037)],16,True)
        group('Saloon')

# pack binary glTF
def accessor(array,dtype,target,kind,normalized=False):
    while len(buf)%4:buf.append(0)
    a=np.asarray(array,dtype=dtype)
    root['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,'target':target})
    buf.extend(a.tobytes())
    ac={'bufferView':len(root['bufferViews'])-1,'componentType':{'f':5126,'H':5123,'I':5125,'B':5121}[dtype],'count':len(a),'type':kind}
    if normalized:ac['normalized']=True
    if dtype=='f':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    root['accessors'].append(ac)
    return len(root['accessors'])-1
variants={key:geos.pop(key) for key in ['Disc12','Disc14']}
for filename,groups,exterior in [('inserts.glb',variants,False),('car.glb',geos,True)]:
    root={'asset':{'version':'2.0','generator':'Terrikon T100 procedural coachbuilder'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':mats,'accessors':[],'bufferViews':[]}
    buf=bytearray()
    verts=faces=calls=0
    for name,parts in groups.items():
        i=len(root['nodes'])
        root['scenes'][0]['nodes'].append(i)
        root['nodes'].append({'name':name,'translation':list(offsets[name]),'mesh':i})
        mesh={'name':name,'primitives':[]}
        root['meshes'].append(mesh)
        for m,(v,f,col,n) in parts.items():
            p=np.asarray(v);tri=np.asarray(f)
            # area-weighted vertex normals
            a,b,c=p[tri].transpose((1,0,2))
            nor=np.cross(b-a,c-a)
            # Remove zero-area seam triangles and compact the vertex stream.
            keep=np.linalg.norm(nor,axis=1)>1.e-12
            if not np.all(keep):
                nor=nor[keep]
                used,back=np.unique(tri[keep].reshape(-1),return_inverse=True)
                tri=back.reshape(-1,3)
                p=p[used]
                col=np.asarray(col)[used]
            n=np.zeros_like(p)
            for corner in tri.T:np.add.at(n,corner,nor)
            n[np.linalg.norm(n,axis=1)<1.e-12]=Y
            n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
            if m==paint:
                # Average adjacent panel normals in an angle- and distance-weighted
                # neighbourhood. Reverse two-sided windings for the calculation.
                from scipy.spatial import cKDTree
                dist,neighbour=cKDTree(p).query(p,k=28)
                dot=np.sum(n[:,None]*n[neighbour],axis=-1)
                # Gradual falloff keeps the highlights continuous across the
                # roof rails, wheel arches, wing tips and the bonnet return.
                x,y,z=p.T
                smooth_zone=np.clip((abs(z)-1.21)/.39,0.,1.)*np.clip((abs(x)-.46)/.29,0.,1.)
                bonnet=np.clip((-z-1.02)/.47,0,1)*np.clip((y-.61)/.1,0,1)
                pillar=np.clip((y-.784)/.127,0,1)*np.clip((abs(x)-.44)/.24,0,1)
                region=np.maximum.reduce([smooth_zone,bonnet,pillar])
                span=(.024+.023*region)[:,None]
                w=np.exp(-(dist/span)**2)*np.clip((abs(dot)-.739)/.24,0,1)
                q=np.sum(n[neighbour]*(w*np.sign(dot))[:,:,None],axis=1)
                q/=np.maximum(1e-12,np.linalg.norm(q,axis=1,keepdims=True))
                blend=(.62+.285*region)[:,None]
                n=n*(1.-blend)+q*blend
                n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
            attrs={'POSITION':accessor(p,'f',34962,'VEC3'),'NORMAL':accessor(n,'f',34962,'VEC3')}
            if m==paint:
                uv=np.asarray(paint_coords)
                if not np.all(keep):uv=uv[used]
                attrs['TEXCOORD_0']=accessor(uv,'f',34962,'VEC2')
                attrs['TANGENT']=accessor(surface_tangents(p,uv,tri,n),'f',34962,'VEC4')
            if m in light_uv:
                uv=np.asarray(light_uv[m])
                if not np.all(keep):uv=uv[used]
                attrs['TEXCOORD_0']=accessor(uv,'f',34962,'VEC2')
            if np.min(col)<1:
                colors=np.clip(np.array(col)*255,0,255).astype('B')
                colors=np.column_stack([colors,np.full(len(col),255,dtype='B')])
                attrs['COLOR_0']=accessor(colors,'B',34962,'VEC4',True)
            mesh['primitives'].append({'attributes':attrs,'material':int(m),'indices':accessor(tri.flatten(),'I' if len(p)>65535 else 'H',34963,'SCALAR')})
            verts+=len(p);faces+=len(tri);calls+=1
    while len(buf)%4:buf.append(0)
    if exterior:
        install_finish(root,buf,mats[paint])
        lamp_atlas(root,buf,[mats[beam]])
        rear_atlas(root,buf,[mats[m] for m in [brake,tail,orange,reverse]])
    while len(buf)%4:buf.append(0)
    root['buffers']=[{'byteLength':len(buf)}]
    if any(i not in [p['material'] for m in root['meshes'] for p in m['primitives']] for i in range(len(mats))):
        used=sorted(set(pr['material'] for mesh in root['meshes'] for pr in mesh['primitives']))
        root['materials']=[mats[i] for i in used]
        for mesh in root['meshes']:
            for pr in mesh['primitives']:pr['material']=used.index(pr['material'])
    metadata=json.dumps(root,separators=(',',':'),allow_nan=False).encode()
    metadata+=b' '*(-len(metadata)%4)
    with open(filename,'wb') as out:
        out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
        out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
    print(filename,verts,'vertices',faces,'triangles',calls,'primitives')
