"""Generate the original Terrikon 071 sport saloon. Python 3 + numpy.
Coordinates are in metres, +Y up, -Z forward. Run python make.py.
Low-poly variant: python make.py --traffic
Optional inspection: blender -b --python studio.py"""
import numpy as np, json, struct, random, math
from math import *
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
paint=mat('Paint','ae2a1c',.48,.24)
trim=mat('Trim','212226',0,.52)
rub=mat('Rubber','141414',.05,.74)
black=mat('Recess','08090b',.02,.92)
chrome=mat('Chrome','dfdedd',.96,.21)
metal=mat('Alloy','a7aaad',.74,.34)
mud=mat('RoadDust','705b46',.03,.96)
glass=mat('Glass','354355',.36,.16,None,.49)
ws=mat('Windshield','4f6270',.18,.18,None,.2)
tail=mat('Tail','d30808',.2,.24,'940203')
brake=mat('Brake','fc1010',.12,.24,'ec0801')
orange=mat('Indicator','ff880c',.3,.27,'743300')
beam=mat('Beam','ffeed2',.5,.18,'fee3a7')
white=mat('Plate','e7e5df',.05,.45)
cloth=mat('Upholstery','303033',0,.86)
dark=mat('DarkAlloy','343537',.67,.43)
backlight=mat('Cluster','ffeac0',0,.35,'ffc279')
geos=defaultdict(lambda:defaultdict(lambda:[[],[],[],[]]))
offsets={'Saloon':O}
node='Saloon'; offset=O
def group(name,at=O):
    global node,offset
    node=name;offset=at; offsets[name]=at
def geom(a,p,f,col=None,n=None):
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
def corner(a,c,S,r=.02,axis=Y,n=4,tone=None):
    # horizontal rounded rectangle
    x,y,z=S; r=min(x/2,z/2,r)
    ring=[V(sx*(x/2-r)+r*cos(th),0,sz*(z/2-r)+r*sin(th)) for sx,sz,an in [(1,-1,-1),(1,1,0),(-1,1,1),(-1,-1,2)] for th in np.linspace(an*pi/2,(an+1)*pi/2,n)]
    rings=[np.asarray(ring)+np.array(c)+Y*d*y/2 for d in [-1,1]]
    grid(a,rings,True)
    for p in rings:poly(a,p,tone)
def arch(z,r=.386):
    d=abs(abs(z)-1.25)
    return .205 if d>r else .32+sqrt(max(0,r*r-d*d))
def width(z):
    d=max(0,abs(z)-1.98)
    return .812+sqrt(max(.0,.09**2-d*d))-.09-.01*(z/2.1)**2
def belt(z):return .864+.014*z-.012*(z/2.1)**4
def side(z,y):
    return width(z)+np.interp(y,[.20,.27,.39,.69,.74,.795,.834,.9],[-.045,-.018,-.003,.009,.009,.004,-.002,-.018])
def path(z,y,s,d=.0):return V(s*(side(z,y)+d),y,z)
def wheelarch(z,r):
    return [(z-r,.205),(z-r,.32)]+[(z-r*cos(a),.32+r*sin(a)) for a in np.linspace(0,pi,27)[1:-1]]+[(z+r,.32),(z+r,.205)]
borders=[(-2.07,.205),(-2.067,.205),(-2.056,.205),(-2.04,.205),(-2.02,.205),(-1.98,.205),(-1.75,.205)]
borders+=wheelarch(-1.25,.386)+[(-.77,.205),(-.5,.205),(0,.205),(.4,.205),(.71,.205)]+wheelarch(1.25,.386)+[(-a,b) for a,b in borders[::-1]]
for s in [-1,1]:
    sections=[];tones=[]
    for z,b in borders:
        y=belt(z)
        heights=[b]+[max(b+.0001*(i+1),h) for i,h in enumerate([.267,.39,.71,.745,y-.048,y-.023,y-.010,y])]
        sections.append([path(z,h,s) for h in heights])
        tones.append([[k]*3 for k in [.47,.69,.95,1,.97,1,.95,1,1]])
    grid(paint,sections,False,tones)
    for zc in [-1.25,1.25]:
        e=np.array([path(z,y,s,.002) for z,y in wheelarch(zc,.386)])
        outer=np.array([path(z,y,s,.008) for z,y in wheelarch(zc,.415)])
        mid=np.array([path(z,y,s,.016) for z,y in wheelarch(zc,.395)])
        lip=e.copy();lip[:,0]=s*.773
        well=e.copy();well[:,0]=s*.525
        grid(paint,[lip,e,mid,outer])
        grid(black,[lip,well]);poly(black,well)
        block(rub,(.70*s,.202,zc+.392),(.226,.243,.023),.006)
        for i in range(5):block(trim,(s*(.65+i*.03),.17,zc+.405),(.006,.116,.005))
        # gritty mud encrusting the trailing arch
        for _ in range(319):
            a=random.uniform(-.1,pi+.1);r=.401+random.expovariate(25)
            z=zc+r*cos(a);h=.32+r*sin(a)
            if abs(z)>1.95 or h>.796 or h<.205:continue
            cen=path(z,h,s,.014 if r<.414 else .003)
            u=Y*random.uniform(.001,.006);w=Z*random.uniform(.001,.009)+u*.8
            poly(mud,[cen-u,cen+w,cen+u,cen-w],random.uniform(.31,1.))
    for z0,z1 in [(-2.02,-1.685),(-.817,.817),(1.685,2.02)]:
        block(trim,[s*.819,.445,(z0+z1)/2],[.016,.047,z1-z0],.006)
        block(metal,[s*.829,.451,(z0+z1)/2],[.002,.005,z1-z0-.01])
    block(trim,[s*.77,.212,0],[.086,.092,1.703],.01)
    block(paint,[s*.805,.254,0],[.029,.026,1.708],.005)
    for i in range(175):
        z=random.uniform(-2,2);h=.215+random.expovariate(13)
        if h>arch(z)+.005 and h<.69:
            c=path(z,h,s,.006)
            poly(mud,[c+Z*.009,c+Y*.006,c-Z*random.uniform(.002,.036)],random.uniform(.39,1))
    # panel seams
    for de in [[(-.831,.85),(-.839,.77),(-.829,.49),(-.8,.323),(-.75,.292),(.75,.292),(.812,.332),(.856,.47),(1.014,.672),(1.036,.73),(1.048,.875)],[(.181,.857),(.186,.72),(.183,.292)],[(-1.999,.75),(-1.85,.75),(-1.5,.75),(-.80,.75),(.07,.75),(.9,.75),(1.64,.75),(1.94,.75),(2,.75)]]:
        line(black,[path(z,h,s,.003) for z,h in de],.0037,5)
    for z in [.05,.854]:
        block(rub,[s*.822,.787,z],[.019,.051,.157],.009)
        block(chrome,[s*.835,.798,z],[.018,.021,.14],.006)
        block(dark,[s*.832,.775,z],[.012,.025,.113],.004)
        cyl(chrome,[s*.819,.713,z+.036],[s*.827,.713,z+.036],.013)
        block(black,[s*.828,.712,z+.036],[.002,.011,.003])
    block(trim,[s*.818,.651,-1.845],[.024,.043,.1],.008)
    block(orange,[s*.83,.651,-1.845],[.014,.032,.082],.006)
    line(chrome,[path(z,belt(z)-.005,s,.003) for z in [-2.02,-1.98,-1.2,-.89,.2,1.19,1.92,1.98,2.018]],.0054)
    if s>0:
        l=[(1.712,.619),(1.84,.619),(1.86,.64),(1.86,.73),(1.726,.73),(1.712,.712),(1.712,.619)]
        line(black,[path(z,h,s,.003) for z,h in l],.0026)
# belly / engine and exhaust
block(black,[0,.246,0],[1.236,.159,3.98],.018)
block(dark,[0,.182,.25],[.353,.087,3.27],.012)
for z in [-1.25,1.25]:
    cyl(dark,[-.68,.321,z],[.68,.321,z],.087)
for s in [-1,1]:
    block(trim,[s*.684,.281,0],[.192,.156,1.69],.008)
# upper shell crowned bonnet and boot
def crown(x,z):
    return belt(z)+.033*(1-(abs(x)/width(z))**5)+.011*(1-(abs(x)/width(z))**2)
def top(x,z):return V(x,crown(x,z),z)
for gridz in [[z for z,_ in borders],]:
    grid(paint,[[top(width(z)*u,z) for u in [-1,-.988,-.947,-.802,-.594,-.28,0,.28,.594,.802,.947,.988,1]] for z in gridz if z<=-.82])
    grid(paint,[[top(width(z)*u,z) for u in [-1,-.988,-.947,-.802,-.594,-.28,0,.28,.594,.802,.947,.988,1]] for z in gridz if z>=1.146])
for z,s in [(-.953,-1),(1.268,1)]:
    line(black,[top(x,z) for x in np.linspace(-.71,.71,22)],.004)
    for d in [-1,1]:
        line(black,[top(d*.71,t) for t in np.linspace(z,s*2.068,9)],.004)
        if s<0:
            line(paint,[top(d*(.544-.05*(t+2)),t) for t in np.linspace(-1.983,-1.041,12)],.009)
for i in [-1,1]:
    block(rub,top(.39*i,-1.015),[.389,.011,.073],.005)
    for j in range(18):block(trim,top(.39*i+j*.02-.17,-1.015)+Y*.006,[.009,.008,.068])
# Roof rails, wrap-around windscreen and backlight
def rail(y,z,sign,d=0):
    return V(sign*(.794-.247*(y-.88)+d),y,z)
def canopy(x,z):
    return 1.427-.042*((z-.154)/.65)**2-.043*(x/.666)**4-.015*(x/.666)**2
grid(paint,[[V(x,canopy(x,z),z) for x in np.linspace(-.673,.673,25)] for z in np.linspace(-.478,.813,21)])
for sign in [-1,1]:
    def wind(u,k,d=.0):
        end=-.478 if sign<0 else .813
        start=-.916 if sign<0 else 1.29
        x=(.765-k*.114)*u
        z=start+k*(end-start)
        z+=sign*(.023*(1-u*u)*sin(pi*k)+.009*(1-u*u)*(1-k)+d)
        h=crown(.765*u,start)*(1-k)+canopy(.651*u,end)*k
        return V(x,h,z)
    grid(ws if sign<0 else glass,[[wind(u,k) for u in np.linspace(-1,1,16)] for k in np.linspace(0,1,9)])
    for k in [0,1]:
        line(rub,[wind(u,k,.002) for u in np.linspace(-1,1,15)],.021,8)
        line(metal,[wind(u,k,.021) for u in np.linspace(-1,1,15)],.0046)
    for s in [-1,1]:
        line(trim,[wind(s,k) for k in np.linspace(0,1,6)],.025)
        line(metal,[wind(s,k,.021) for k in np.linspace(0,1,6)],.005)
        base=rail(.849 if sign<0 else .876, -.911 if sign<0 else 1.234,s)
        roof=rail(1.335,-.452 if sign<0 else .79,s)
        grid(paint,[[wind(s,t),base+(roof-base)*t] for t in np.linspace(0,1,6)])
        if sign>0:
            # printed defrost lines
            for k in np.linspace(.055,.949,16):
                line(dark,[wind(u,k,.0015) for u in np.linspace(-1,1,8)],.00085,3)
        else:
            c=wind(.392*s,.035,.025)
            cyl(trim,c,wind(.392*s+.159,.094,.027),.008)
            p=wind(.392*s+.2,.09,.024)
            line(rub,[wind(u,.106+.13*(u-.392*s),.024) for u in np.linspace(.392*s-.196,.392*s+.495,8)],.0073,5)
for s in [-1,1]:
    def R(h,z,d=0):return rail(h,z,s,d)
    def panel(a,pts,d=0):poly(a,[R(h,z,d) for z,h in pts])
    # Glass and metal outer frame
    front=[(-.78,.913),(.138,.929),(.138,1.31),(-.384,1.291),(-.423,1.283),(-.758,.95)]
    rear=[(.222,.93),(1.034,.945),(.982,1.076),(.746,1.299),(.691,1.313),(.222,1.31)]
    for p in [front,rear]:
        panel(glass,p)
        for t in [-.003,.009]:
            path1=[R(h,z,t) for z,h in p+[p[0]]]
            line(trim,path1,.018,8)
        line(chrome,[R(h,z,.026) for z,h in p+[p[0]]],.0053)
    panel(paint,[(-.916,.84),(-.78,.913),(-.423,1.283),(-.384,1.291),(-.449,1.355)])
    panel(paint,[(1.034,.945),(1.332,.884),(.823,1.349),(.689,1.313),(.746,1.299),(.982,1.076)])
    panel(trim,[(.138,.929),(.222,.93),(.222,1.31),(.138,1.31)])
    for z in [.135,.215,.176]:line(rub,[R(.913,z,.013),R(1.322,z,.013)],.005)
    for i in range(4):
        t=i*.025
        line(rub,[R(1.033+t,.99-t,.005),R(1.033+t,1.129-t,.005)],.0075)
    line(trim,[R(.934,-.582,.004),R(1.12,-.582,.004)],.008)
    line(chrome,[R(.934,-.582,.012),R(1.12,-.582,.012)],.004)
    line(trim,[R(.948,.773,.003),R(1.27,.773,.003)],.01)
    line(chrome,[R(.948,.773,.013),R(1.27,.773,.013)],.004)
    roofedge=[V(.673*s,canopy(.673,z),z) for z in np.linspace(-.478,.813,16)]
    grid(paint,[roofedge,[R(1.281+.03*sin(i*pi/15),p[2]) for i,p in enumerate(roofedge)]])
    line(paint,roofedge,.017)
    line(chrome,[p+X*.017*s for p in roofedge],.005)
    line(trim,[R(.858,-.881,.015),R(1.323,-.462,.015)]+[p+X*.012*s-Y*.01 for p in roofedge]+[R(.903,1.299,.015)],.0067)
    panel(paint,[(-.928,.83),(1.302,.856),(1.302,.894),(1.034,.945),(-.78,.913)])
    line(trim,[R(.913,-.82,.017),R(.945,1.096,.017)],.013)
    line(chrome,[R(.901,-.82,.018),R(.935,1.087,.018)],.006)
    line(black,[R(.857,.181,.002),R(.927,.181,.002)],.004)
    line(black,[R(.848,-.831,.002),R(.913,-.82,.002)],.004)
    line(black,[R(.874,1.048,.002),R(.944,1.048,.002)],.004)
    # mirrors
    panel(trim,[(-.797,.913),(-.657,.913),(-.657,1.043)],.016)
    cyl(trim,R(.945,-.7,.0),[s*.934,.991,-.685],.028)
    vec=(V(.966,0,-.258*s),Y,V(.258*s,0,.966))
    orig=V(.974*s,1.02,-.686)
    block(trim,orig,[.198,.126,.082],.023,vec)
    block(dark,orig+vec[2]*.039,[.183,.113,.015],.007,vec)
    block(chrome,orig+vec[2]*.047,[.162,.094,.005],.002,vec,.65)
    # door cards
    block(trim,[s*.753,.605,.08],[.058,.564,1.86],.015)
    for z in [-.307,.625]:
        block(cloth,[s*.722,.673,z],[.026,.298,.833],.013)
        block(trim,[s*.689,.58,z],[.077,.059,.569],.021)
        block(metal,[s*.704,.742,z-.203],[.019,.034,.127],.007)
block(cloth,[0,1.349,.17],[1.317,.034,1.197],.015)
block(trim,[0,.318,.142],[1.413,.059,2.088],.019)
# cabin seats, piping and trim
for s in [-1,1]:
    x=.364*s
    for z in [.039,.675]:
        block(trim,[x,.42,z],[.574,.172,.577],.052)
        block(cloth,[x,.5,z],[.422,.089,.492],.034)
        v=V(0,.981,.194);w=V(0,.194,-.981)
        c=V(x,.75 if z<.5 else .694,z+.303)
        frame=(X,v,w)
        block(trim,c,[.569,.612,.127],.047,frame)
        block(cloth,c+w*.056,[.396,.529,.042],.019,frame)
        for side2 in [-1,1]:
            block(cloth,c+w*.063+X*side2*.238,[.088,.52,.11],.03,frame)
            block(cloth,[x+side2*.237,.49,z],[.098,.124,.511],.039)
            if z<.5:cyl(chrome,c+X*side2*.079+v*.262,c+X*side2*.079+v*.401,.009)
        for i in range(8):
            block(trim,c+w*.077+v*(.07*i-.243),[.371,.006,.003],.001,frame)
        if z<.5:block(trim,c+v*.432,[.33,.202,.143],.04,frame)
# rear shelf and inspection mirror
block(trim,[0,.865,1.251],[1.482,.057,.329],.018)
cyl(trim,[0,1.34,-.503],[0,1.256,-.362],.012)
block(trim,[0,1.252,-.357],[.273,.084,.039],.015)
block(chrome,[0,1.252,-.336],[.251,.063,.004],.002,tone=.45)
# wrapping dash 
block(trim,[0,.733,-.765],[1.501,.304,.535],.066)
block(cloth,[0,.725,-.516],[1.477,.19,.058],.027)
block(trim,[0,.622,-.517],[1.427,.046,.078],.014)
block(trim,[.381,.715,-.482],[.476,.151,.031],.012)
block(metal,[.381,.764,-.463],[.096,.014,.013],.003)
for x in [-.652,.625,.067,.219]:
    block(black,[x,.803,-.48],[.137,.085,.044],.012)
    for i in range(5):block(dark,[x,.773+i*.015,-.458],[.126,.006,.015])
    block(metal,[x,.804,-.452],[.025,.009,.006])
# centre console, switches, stereo with display
block(trim,[0,.52,-.382],[.274,.376,.205],.033)
block(trim,[0,.407,-.06],[.24,.146,.748],.032)
block(black,[0,.607,-.275],[.242,.077,.022],.008)
block(backlight,[0,.611,-.263],[.084,.018,.002],tone=.34)
for s in [-1,1]:
    cyl(dark,[s*.089,.608,-.269],[s*.089,.608,-.245],.021)
for i in range(5):
    block(rub,[-.09+i*.045,.707,-.436],[.035,.051,.081],.006)
    block(tail if i==2 else white,[-.09+i*.045,.715,-.394],[.017,.008,.002])
cyl(trim,[0,.453,-.147],[0,.635,-.101],.014)
rev(trim,V(0,.627,-.104),Y,[(-.021,.018),(0,.033),(.035,.032),(.043,.024)],18,True)
block(rub,[0,.488,-.147],[.136,.045,.147],.022)
cyl(trim,[.067,.468,.145],[.067,.543,-.049],.019)
# clockwork instrument cluster 
cent=V(-.36,.855,-.529)
v=unit(V(0,1,-.28));w=np.cross(X,v);frame=(X,v,w)
block(trim,cent,[.492,.207,.19],.029,frame)
block(black,cent+w*.095,[.451,.177,.024],.01,frame)
for j,(x,r) in enumerate([(-.078,.073),(.078,.073),(.187,.028)]):
    c=cent+X*x+w*.105
    rev(chrome,c,w,[(0,r),(.008,r),(.011,r-.003),(.011,r-.005)],40)
    cyl(black,c,c+w*.01,r-.005,36)
    limit=[45,40,10][j]; step=[20,1,1][j]
    for i in range(limit+1):
        th=1.23*pi-1.47*pi*i/limit
        d=X*cos(th)+v*sin(th)
        m=brake if j==1 and i>=33 else backlight
        line(m,[c+w*.012+d*(r-.008),c+w*.012+d*(r-(.016 if i%5==0 else .012))],.00093 if i%5 else .00145,4)
        if i%5==0 and j!=2:
            text=str((i//5)*step)
            base=c+w*.012+d*(r-.027)
            # seven-segment instrument markings
            segs=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
            for ix,l in enumerate(text):
                centre=base+X*((ix-.5*(len(text)-1))*.0067)
                for id,(xx,yy,vert) in enumerate([(0,2,0),(1,1,1),(1,-1,1),(0,-2,0),(-1,-1,1),(-1,1,1),(0,0,0)]):
                    if 'abcdefg'[id] in segs[int(l)]:
                        q=centre+X*(xx*.00229)+v*(yy*.00229)
                        u=(X if not vert else v)*.00225
                        z=(v if not vert else X)*.00048
                        quad(m,q-u-z,q+u-z,q+u+z,q-u+z)
    if j<2:
        cunit=c+w*.013-v*.029
        # instrument unit legends
        font={
            'K':[[[0,0],[0,2]],[[1,2],[0,1],[1,0]]],
            'M':[[[0,0],[0,2],[.6,1],[1.2,2],[1.2,0]]],
            '/':[[[0,0],[1,2]]],
            'H':[[[0,0],[0,2]],[[1,0],[1,2]],[[0,1],[1,1]]],
            'R':[[[0,0],[0,2],[1,2],[1,1],[0,1],[1,0]]],
            'P':[[[0,0],[0,2],[1,2],[1,1],[0,1]]]
        }
        letters=['KM/H','RPM'][j]
        for ix,k in enumerate(letters):
            for seg in font[k]:
                line(backlight,[cunit+X*(.0045*(ix-len(letters)/2)+.0027*u)+v*h*.0027 for u,h in seg],.00037,4)
    if j==2:
        for i in range(3):
            block([tail,backlight,orange][i],c+w*.013+v*(-.046)+X*(i-1)*.017,[.01,.006,.003],.001,frame)
    group('Speed' if j==0 else 'RPM' if j==1 else 'Temp',c+w*.016)
    d=X*cos(1.23*pi)+v*sin(1.23*pi)
    cyl(orange,offset-d*.01,offset+d*(r-.009),.002,6)
    cyl(trim,offset-w*.002,offset+w*.005,.008,10)
    group('Saloon')
# tilted steering wheel
hub=V(-.36,.857,-.289)
up=unit(V(0,1,-.42));axis=np.cross(X,up)
cyl(trim,hub-axis*.25,hub,.048)
group('Steering',hub)
rev(rub,hub,axis,[(.016*sin(t),.176+.016*cos(t)) for t in np.linspace(0,tau,12)],56)
for theta in [pi+.2,-.2,pi*1.5]:
    d=X*cos(theta)+up*sin(theta)
    block(trim,hub+d*.11,[.138,.047,.03],.011,(d,np.cross(axis,d),axis))
    block(dark,hub+d*.11+axis*.015,[.096,.021,.005],.002,(d,np.cross(axis,d),axis))
block(trim,hub,[.167,.098,.077],.022,(X,up,axis))
block(metal,hub+axis*.04,[.047,.018,.005],.002,(X,up,axis))
group('Saloon')
for s in [-1,1]:
    cyl(trim,hub-axis*.079,hub-axis*.101+s*.216*X+.025*Y,.008)
    block(trim,hub-axis*.101+s*.214*X+.025*Y,[.081,.029,.028],.01)
# rear shelf stop lamp
block(trim,[0,.928,1.159],[.346,.036,.087],.012)
block(brake,[0,.931,1.204],[.315,.017,.007],.003)
# chrome boot trim
line(metal,[[-.703,.773,2.072],[.703,.773,2.072]],.0033)
# front and rear valances, appliques, bumpers 
for s in [-1,1]:
    positions=np.array([width(2.07)*u for u in [-1,-.988,-.947,-.802,-.594,-.28,0,.28,.594,.802,.947,.988,1]])
    grid(paint,[[V(x,.205+(crown(x,2.07*s)-.205)*t,2.07*s) for x in positions] for t in (0,.25,.5,.75,1)])
    block(trim,[0,.396,s*2.091],[1.637,.137,.138],.032)
    block(metal,[0,.435,s*2.16],[1.566,.026,.008],.004)
    block(rub,[0,.38,s*2.163],[1.564,.039,.013],.006)
    for k in [-1,1]:
        block(trim,[k*.794,.399,s*1.984],[.074,.133,.281],.024)
        block(metal,[k*.831,.436,s*1.991],[.004,.025,.259])
        block(rub,[k*.529,.403,s*2.166],[.062,.159,.059],.009)
        for i in range(63):
            x=random.uniform(.02,.741);h=random.uniform(.209,.331)
            p=V(x*k,h,s*2.072)
            poly(mud,[p+Y*random.uniform(.003,.019),p-X*.006,p+X*.0035],.53)
    # plate
    yc=.593 if s>0 else .408
    z=2.09 if s>0 else 2.179
    block(trim,[0,yc,s*z],[.54,.136,.026],.009)
    block(white,[0,yc,s*(z+.014)],[.514,.112,.006],.003)
    font={
        'Т':[[[0,1],[1,1]],[[.5,1],[.5,0]]],
        '0':[[[.25,0],[.75,0],[1,.16],[1,.84],[.75,1],[.25,1],[0,.84],[0,.16],[.25,0]]],
        '7':[[[0,1],[1,1],[.23,0]]],
        '1':[[[0,.73],[.55,1],[.55,0]],[[.17,0],[1,0]]],
        'К':[[[0,1],[0,0]],[[1,1],[0,.45],[.25,.57],[1,0]]],
        'Н':[[[0,0],[0,1]],[[0,.5],[1,.5]],[[1,1],[1,0]]],
        '2':[[[0,.78],[.12,1],[.83,1],[1,.76],[0,0],[1,0]]],
        '4':[[[.77,0],[.77,1],[0,.29],[1,.29]]]
    }
    for i,letter in enumerate('Т071КН24'):
        wid=.038 if i<6 else .029
        height=.064 if i in (0,4,5) else .079 if i<6 else .055
        x=[-.228,-.157,-.099,-.041,.033,.091,.164,.208][i]
        for strip in font[letter]:
            path1=[V(s*(x+u*wid),yc-.037+height*v+(.025 if i>=6 else 0),s*(z+.017)) for u,v in strip]
            line(black,path1,.0055 if i<6 else .0042,6)
    block(black,[.149*s,yc,s*(z+.017)],[.002,.109,.002])
    block(trim,[.20*s,yc-.031,s*(z+.018)],[.067,.01,.002])
    for k in [-1,1]:
        cyl(dark,[.241*k,yc,z*s],[.241*k,yc,(z+.022)*s],.005)
# rear light housings, stacked reflector optics
for s in [-1,1]:
    xx=.513*s
    block(black,[xx,.645,2.077],[.442,.196,.039],.011)
    block(chrome,[xx,.645,2.093],[.427,.18,.012],.005)
    block(trim,[xx,.645,2.099],[.418,.173,.013],.006)
    for x,w,y,h,a in [(.634,.14,.686,.071,orange),(.634,.14,.603,.068,tail),(.476,.157,.645,.152,brake),(.349,.081,.686,.07,white),(.349,.081,.603,.068,tail)]:
        block(a,[x*s,y,2.108],[w,h,.019],.007)
        for i in range(int((w-.009)/.008)):
            c=V(s*(x-w/2+.011+.008*i),y,2.117)
            block(a,c,[.0039,h-.014,.002],tone=.46 if i%2 else .73)
        for i in range(int((h-.009)/.017)):
            c=V(s*x,y-h/2+.012+.017*i,2.1185)
            block(a,c,[w-.012,.0018,.001],tone=.29)
    for i in [-1,1]:
        cyl(dark,[xx+i*.199,.645,2.095],[xx+i*.199,.645,2.119],.005)
    block(rub,[s*.649,.272,2.075],[.145,.051,.022],.008)
    block(tail,[s*.649,.272,2.088],[.127,.039,.012],.005)
# deck shutline, wing and badge
line(black,[V(x,.77,2.072) for x in [-.703,.703]],.0048)
for s in [-1,1]:line(black,[[.703*s,.77,2.071],[.703*s,.895,2.07]],.004)
block(trim,[0,.712,2.078],[.289,.044,.05],.008)
block(metal,[0,.723,2.106],[.256,.009,.005])
cyl(chrome,[0,.724,2.097],[0,.724,2.115],.014)
for s in [-1,1]:
    block(beam,[.11*s,.695,2.093],[.048,.008,.016])
block(metal,[0,.831,2.074],[.123,.042,.013],.006)
block(black,[0,.831,2.083],[.114,.035,.005],.002)
for i in [-1,0,1]:
    line(chrome,[[-.024+i*.024,.82,2.088],[i*.024,.842,2.088],[.012+i*.024,.842,2.088]],.0033)
for i,letter in enumerate('071'):
    for path1 in font[letter]:
        line(chrome,[V(.507+i*.044+u*.026,.811+v*.039,2.077) for u,v in path1],.004)
for x in [-.621,.621]:
    block(trim,[x,.927,1.975],[.074,.061,.126],.015)
wingx=np.linspace(-.779,.779,34)
def wing(x,z):
    return V(x,.95-.031*(abs(x)/.779)**4+(z-1.955)*.227,z-.041*(abs(x)/.779)**4)
wingrings=[[wing(x,z)+Y*h for z,h in [(1.89,0),(1.926,.016),(2.061,.017),(2.081,.011),(2.081,-.019),(1.94,-.019)]] for x in wingx]
grid(trim,wingrings,True)
poly(trim,wingrings[0]);poly(trim,wingrings[-1])
# angled exhaust trim
c=V(-.5,.182,2.051)
rev(chrome,c,Z,[(-.255,.047),(.069,.047),(.074,.042),(.074,.038),(.066,.038)],28)
cyl(black,c-Z*.02,c+Z*.069,.038,28)
cyl(dark,c-Z*.695,c-Z*.211,.074,20)
# radiator and front optical units
block(black,[0,.649,-2.083],[1.456,.237,.044],.016)
block(chrome,[0,.65,-2.102],[.742,.23,.016],.007)
block(black,[0,.65,-2.111],[.727,.211,.008],.003)
for y in np.linspace(.562,.736,8):
    block(dark,[0,y,-2.12],[.721,.012,.017],.004)
for x in [-.124,0,.124]:block(trim,[x,.65,-2.119],[.007,.205,.011])
block(metal,[0,.646,-2.136],[.09,.052,.022],.009)
block(trim,[0,.646,-2.148],[.078,.041,.005])
for s in [-1,1]:
    x=.519*s
    block(chrome,[x,.65,-2.109],[.276,.203,.022],.01)
    block(trim,[x,.65,-2.117],[.268,.192,.019],.009)
    block(metal,[x,.651,-2.126],[.251,.173,.012],.005)
    for k in [-1,1]:
        p=V(x+k*.06,.65,-2.127)
        rev(chrome,p,-Z,[(0,.062),(.017,.056),(.006,.048),(.001,.037)],32)
        cyl(beam,p,p-.012*Z,.047,24)
        cyl(beam,p-.014*Z,p-.024*Z,.019,12)
    for i in range(22):
        block(beam,[x+i*.0116-.122,.651,-2.151],[.0035,.163,.003])
    for i in range(7):
        block(chrome,[x,.58+.023*i,-2.152],[.245,.0015,.001])
    block(ws,[x,.65,-2.154],[.253,.175,.006],.003)
    block(orange,[s*.696,.65,-2.116],[.068,.193,.055],.016)
    for i in range(6):
        block(orange,[s*(.671+i*.009),.65,-2.145],[.004,.17,.002],tone=.54)
    block(trim,[s*.598,.284,-2.075],[.211,.076,.044],.012)
    block(beam,[s*.598,.284,-2.098],[.171,.053,.015],.007)
    for y in [.251,.274,.297]:
        block(black,[s*.208,y,-2.074],[.352,.014,.009],.004)
# Wheels in their own local coordinate frames, separate fixed calipers
for z,d in [(-1.25,'F'),(1.25,'R')]:
    for s,a in [(-1,'L'),(1,'R')]:
        h=V(.715*s,.32,z)
        out=X*s
        # floating caliper
        block(paint,h+out*.019+Z*.107,[.065,.104,.056],.012)
        group(d+a,h)
        def ring(m,p,n=40,cap=False,col=None):rev(m,h,out,p,n,cap,col)
        ring(rub,[(-.074,.199),(-.088,.207),(-.099,.23),(-.103,.252),(-.099,.284),(-.089,.302),(-.078,.313),(.078,.313),(.089,.302),(.099,.284),(.103,.268),(.101,.229),(.09,.207),(.074,.199),(-.074,.199)],48)
        ring(rub,[(.101,.252),(.104,.254),(.104,.257),(.101,.26)],48)
        ring(rub,[(.101,.226),(.104,.228),(.104,.23),(.101,.231)],48)
        # actual segmented tread
        for i in range(48):
            theta=tau*i/48
            rd=Z*sin(theta)+Y*cos(theta);t=np.cross(out,rd)
            for k in [-1,1]:
                v=unit(out+t*.37*k)
                block(rub,h+rd*.315+k*out*.059,[.057,.009,.031],0,(v,rd,np.cross(v,rd)),.84 if i%2 else .98)
                block(rub,h+rd*.315+k*out*.019,[.032,.009,.035],0,(v,rd,np.cross(v,rd)))
            if i%2==0:
                block(rub,h+rd*.277+out*.101,[.005,.028,.009],0,(out,rd,t),.79)
        # brake discs and ventilation holes
        ring(dark,[(-.071,.177),(.066,.177),(.062,.193),(-.061,.193)],36)
        ring(metal,[(-.012,.144),(.009,.144)],36,True)
        for i in range(24):
            th=i*tau/24
            q=h+out*.01+Y*.129*cos(th)+Z*.129*sin(th)
            cyl(dark,q,q+out*.001,.0035,6)
        ring(dark,[(.009,.078),(.021,.068),(.027,.064)],24,True)
        ring(metal,[(-.073,.203),(.094,.203),(.103,.196),(.105,.191),(.101,.184),(.076,.18),(.065,.172)],48)
        ring(chrome,[(.101,.198),(.105,.197),(.106,.194),(.105,.188)],48)
        for i in range(12):
            th=(i+.5)*tau/12
            rd=Y*cos(th)+Z*sin(th)
            v=np.cross(out,rd)
            # tapered cast spoke
            points=[]
            for r,deep,w in [(.047,.078,.018),(.081,.081,.013),(.163,.088,.012),(.185,.098,.019)]:
                c=h+rd*r+out*deep+v*(r-.08)*.083
                points.append([c+out*hh+v*ww for hh,ww in [(-.024,-w),(-.002,-w),(.003,-w+.005),(.003,w-.005),(-.002,w),(-.024,w)]])
            grid(metal,points,True)
        ring(metal,[(.025,.046),(.056,.067),(.076,.065),(.081,.057)],32,True)
        ring(dark,[(.08,.032),(.085,.028)],20,True)
        ring(chrome,[(.086,.026),(.086,.024)],24)
        for i in range(4):
            q=h+.046*(Y*cos(i*tau/4)+Z*sin(i*tau/4))+out*.08
            cyl(dark,q,q+out*.0035,.011,10)
            cyl(chrome,q+out*.002,q+out*.013,.008,6)
        group('Saloon')
# Optional low-detail static model for traffic. Five render batches.
import sys
traffic='--traffic' in sys.argv
if traffic:
    group('Traffic')
    geos.clear()
    misc=mat('Detail','ffffff',.24,.46)
    mglass=mat('DarkGlass','253241',.48,.19)
    old_geom=geom
    def geom(a,p,f,col=None,n=None):
        if a not in [paint,mglass,brake,beam]:
            tint=np.asarray(mats[a]['pbrMetallicRoughness']['baseColorFactor'][:3])
            col=tint if col is None else tint*col;a=misc
        old_geom(a,p,f,col,n)
    # lower body, valances and trim
    pathz=[(-2.07,.23),(-2.03,.22),(-1.98,.22)]
    for z in [-1.25,1.25]:
        pathz.extend([(z-.369,.22)]+[(z-.369*cos(t),.32+.369*sin(t)) for t in np.linspace(0,pi,9)]+[(z+.369,.22)])
    pathz.extend([(1.98,.22),(2.03,.22),(2.07,.23)])
    for s in [-1,1]:
        grid(paint,[[path(z,y,s),path(z,.705,s),path(z,belt(z),s)] for z,y in pathz])
        for z in [-1.25,1.25]:
            block(black,[.548*s,.468,z],[.045,.539,.757])
            c=V(.715*s,.32,z)
            rev(rub,c,X*s,[(-.095,.285),(-.081,.32),(.082,.32),(.101,.285),(.105,.191)],14,True)
            rev(metal,c,X*s,[(.105,.188),(.114,.183)],14,True)
            cyl(dark,c+X*s*.114,c+X*s*.118,.135,10)
            cyl(metal,c+X*s*.118,c+X*s*.122,.069,8)
        block(trim,[s*.777,.234,0],[.071,.054,1.75])
        block(trim,[s*.82,.449,0],[.016,.054,1.69])
        for z in [-1.85,1.85]:block(trim,[.81*s,.449,z],[.016,.054,.354])
        block(trim,[s*.905,.997,-.69],[.24,.128,.09])
        for z in [.047,.825]:block(metal,[s*.822,.789,z],[.021,.028,.147])
        for z in [-.81,.18,.81]:quad(black,*[path(z+d,y,s,.004) for d,y in [(-.006,.303),(.006,.303),(.006,.852),(-.006,.852)]])
        xs=np.array([-1,-.8,0,.8,1])*width(2.07)
        z=s*2.07
        grid(paint,[[V(x,.22+(crown(x,z)-.22)*t,z) for x in xs] for t in [0,1]])
        block(trim,[0,.396,s*2.094],[1.637,.133,.132])
        block(metal,[0,.435,s*2.168],[1.56,.022,.008])
        block(white,[0,.598 if s>0 else .397,s*(2.088 if s>0 else 2.179)],[.514,.112,.026])
        # lights
        block(black,[s*.505,.645,2.079],[.443,.192,.032])
        block(brake,[s*.443,.645,2.099],[.266,.151,.02])
        block(orange,[s*.644,.678,2.099],[.121,.083,.02])
        block(tail,[s*.644,.601,2.099],[.121,.068,.02])
        block(beam,[s*.515,.648,-2.131],[.239,.172,.028])
        block(orange,[s*.693,.648,-2.127],[.073,.172,.026])
    block(black,[0,.645,-2.091],[1.451,.217,.048])
    for y in [.57,.61,.65,.69,.73]:block(dark,[0,y,-2.116],[.711,.016,.024])
    block(metal,[0,.649,-2.129],[.092,.043,.005])
    block(black,[0,.271,0],[1.23,.131,3.98])
    block(trim,[0,.937,1.978],[1.534,.038,.133])
    # bonnet and roof
    grid(paint,[[top(width(z)*u,z) for u in [-1,-.9,0,.9,1]] for z in [-2.07,-2,-1,.3,1.53,2,2.07]])
    grid(paint,[[V(x,canopy(x,z),z) for x in [-.673,-.49,0,.49,.673]] for z in [-.478,.05,.41,.813]])
    for s in [-1,1]:
        z=-.478 if s==-1 else .813
        grid(trim,[[V(x,h,z) for x in [-.673,-.49,0,.49,.673]] for h in [canopy(.673,z)-.003,canopy(.673,z)+.004]])
        grid(paint,[[V(x,canopy(x,z) if top else canopy(.673,z),z) for x in [-.673,-.49,0,.49,.673]] for top in [0,1]])
        grid(paint,[[V(s*.673,canopy(s*.673,z) if top else 1.316,z) for z in [-.478,.05,.41,.813]] for top in [0,1]])
    for x in [-.112,0,.112]:
        block(metal,[x,.701,2.079],[.096,.017,.024])
    for s in [-1,1]:
        block(trim,[s*.78,.397,s*.001-2.013],[.09,.135,.294])
        block(trim,[s*.78,.397,s*.001+2.013],[.09,.135,.294])
    block(trim,[0,.77,2.073],[1.405,.009,.009])
    block(metal,[0,.826,2.082],[.092,.031,.009])
    def corner3(s,t,u):
        return V(s*(.788-.115*u),belt(-.916 if t<0 else 1.277)*(1-u)+u*canopy(.673,-.478 if t<0 else .813),(-.916 if t<0 else 1.277)*(1-u)+u*(-.478 if t<0 else .813))
    for s in [-1,1]:
        grid(mglass,[[corner3(s,t,u) for t in [-1,1]] for u in [0,1]])
        grid(mglass,[[corner3(t,s,u) for t in [-1,1]] for u in [0,1]])
        for t in [-1,1]:
            cyl(paint,corner3(s,t,0),corner3(s,t,1),.038 if t<0 else .055,6)
        for z in [.178,.81]:
            quad(trim,*[rail(h,z+d,s,.028) for h,d in [(.894,-.031),(.894,.031),(1.322,.031),(1.322,-.031)]])
        for u in [0,1]:
            cyl(trim,corner3(s,-1,u),corner3(s,1,u),.027,6)
            cyl(trim,corner3(-1,s,u),corner3(1,s,u),.021,6)

# pack binary glTF
root={'asset':{'version':'2.0','generator':'Terrikon 071 procedural coachbuilder'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':mats,'accessors':[],'bufferViews':[]}
buf=bytearray()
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
verts=faces=calls=0
for name,parts in geos.items():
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
        attrs={'POSITION':accessor(p,'f',34962,'VEC3'),'NORMAL':accessor(n,'f',34962,'VEC3')}
        if np.min(col)<1:
            colors=np.clip(np.array(col)*255,0,255).astype('B')
            colors=np.column_stack([colors,np.full(len(col),255,dtype='B')])
            attrs['COLOR_0']=accessor(colors,'B',34962,'VEC4',True)
        mesh['primitives'].append({'attributes':attrs,'material':int(m),'indices':accessor(tri.flatten(),'I' if len(p)>65535 else 'H',34963,'SCALAR')})
        verts+=len(p);faces+=len(tri);calls+=1
while len(buf)%4:buf.append(0)
root['buffers']=[{'byteLength':len(buf)}]
if traffic:
    used=sorted(set(pr['material'] for mesh in root['meshes'] for pr in mesh['primitives']))
    root['materials']=[mats[i] for i in used]
    for mesh in root['meshes']:
        for pr in mesh['primitives']:pr['material']=used.index(pr['material'])
metadata=json.dumps(root,separators=(',',':'),allow_nan=False).encode()
metadata+=b' '*(-len(metadata)%4)
with open('traffic.glb' if traffic else 'car.glb','wb') as out:
    out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
    out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
print(verts,'vertices',faces,'triangles',calls,'primitives')
